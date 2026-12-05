/* rafiq.js: her brain. A small state machine (idle, walk, talk, jump, drag, fall) with an
   adaptive frame rate, time-based movement, repaint-only-on-change and hover-based click-through.
   Works inside Electron (window.rafiqBridge) and in a plain browser for testing. */
(function () {
  const A = window.RafiqArt, Lines = window.RafiqLines;
  const bridge = window.rafiqBridge || null;
  const SCALE = 2, CW = A.W * SCALE, CH = A.H * SCALE;
  const FEET = 1 * SCALE; // pixels below the shoes inside the canvas

  const $ = (id) => document.getElementById(id);
  const canvas = $('rafiq'), bubble = $('bubble'), bubbleText = $('bubble-text');
  const ctx = canvas.getContext('2d');
  canvas.width = A.W; canvas.height = A.H;

  let settings = { name: 'Rafiq', look: A.DEFAULT_LOOK, outfit: 'auto', chatty: 'normal', visible: true };
  let look = A.makeLook(settings.look);
  let geo = { width: innerWidth, height: innerHeight, floor: innerHeight, left: 0, right: innerWidth };
  let onBattery = false;

  /* ---------- state ---------- */
  const S = {
    state: 'idle', x: 200, y: 0, vx: 0, vy: 0, dir: 1, target: null,
    frame: 0, frameT: 0, blinkUntil: 0, nextBlink: 0, talkUntil: 0, nextThought: 0, stateUntil: 0,
    dragOff: null, lastKey: '', hover: false,
  };
  const floorY = () => geo.floor - CH + FEET;

  /* ---------- outfit: auto by time and day ---------- */
  function currentOutfit() {
    if (settings.outfit && settings.outfit !== 'auto') return settings.outfit;
    const d = new Date(), h = d.getHours(), day = d.getDay();
    if (h >= 23 || h < 6) return 'pajamas';
    if (day === 5) return 'friday';
    return day % 2 ? 'usual' : 'hoodie';
  }

  /* ---------- drawing (only when something visible changed) ---------- */
  function draw(now) {
    const blink = now < S.blinkUntil;
    const talk = now < S.talkUntil && Math.floor(now / 140) % 2 === 0;
    const pose = S.state === 'walk' ? { name: 'walk', frame: S.frame }
      : S.state === 'drag' ? { name: 'armsUp' }
      : S.state === 'jump' ? { name: 'armsUp' }
      : S.state === 'wave' ? { name: 'wave' }
      : { name: 'stand', blink, talk, smile: !talk };
    const outfit = currentOutfit();
    const key = [outfit, pose.name, pose.frame, blink, talk, S.state === 'wave' ? Math.floor(now / 300) % 2 : 0].join('|');
    if (key !== S.lastKey) {
      A.renderPerson(ctx, look, outfit, pose, Math.floor(now / 300));
      S.lastKey = key;
    }
    canvas.style.transform = `translate3d(${Math.round(S.x)}px, ${Math.round(S.y)}px, 0) scaleX(${S.dir < 0 ? -1 : 1})`;
    // bubble follows her head
    if (!bubble.hidden) {
      const bw = bubble.offsetWidth;
      let bx = S.x + CW / 2 - bw / 2;
      bx = Math.max(geo.left + 8, Math.min(geo.right - bw - 8, bx));
      bubble.style.transform = `translate3d(${Math.round(bx)}px, ${Math.round(S.y - bubble.offsetHeight - 2)}px, 0)`;
      bubble.style.setProperty('--tail', `${Math.round(S.x + CW / 2 - bx - 8)}px`);
    }
  }

  /* ---------- speech bubble: types out letter by letter with soft blips ---------- */
  let typing = null, audio = null;
  function blip() {
    if (!settings.sounds) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'square'; o.frequency.value = 520 + Math.random() * 120;
      g.gain.value = 0.025; o.connect(g).connect(audio.destination);
      o.start(); o.stop(audio.currentTime + 0.03);
    } catch {}
  }
  function say(text, ms) {
    clearTimeout(typing);
    bubble.hidden = false;
    bubbleText.textContent = '';
    bubbleText.dir = 'auto';
    let i = 0;
    const step = () => {
      bubbleText.textContent = text.slice(0, ++i);
      if (i % 2 === 0 && /\S/.test(text[i - 1] || '')) blip();
      if (i < text.length) typing = setTimeout(step, 32);
      else typing = setTimeout(() => { bubble.hidden = true; }, ms || Math.max(2400, text.length * 70));
    };
    step();
    S.talkUntil = performance.now() + text.length * 32 + 300;
    wake();
  }

  /* ---------- behaviour ---------- */
  const rand = (a, b) => a + Math.random() * (b - a);
  const chattyGap = () => ({ quiet: [120, 240], normal: [40, 90], chatty: [15, 30] }[settings.chatty] || [40, 90]).map((s) => s * 1000);
  function scheduleThought(now) { const [a, b] = chattyGap(); S.nextThought = now + rand(a, b); }
  function pickNext(now) {
    const r = Math.random();
    if (r < 0.55) {
      S.state = 'walk';
      S.target = rand(geo.left + 20, geo.right - CW - 20);
      S.dir = S.target > S.x ? 1 : -1;
    } else if (r < 0.65) {
      S.state = 'wave'; S.stateUntil = now + 1600;
    } else {
      S.state = 'idle'; S.stateUntil = now + rand(3000, 9000);
    }
  }
  function thought() {
    const r = Math.random();
    if (r < 0.15) {
      const [q, a] = Lines.joke();
      say(q, 2600); setTimeout(() => say(a + (Math.random() < 0.3 ? ' Ba dum tss.' : ''), 3200), 3000);
    } else if (r < 0.5 && settings.localLines !== false) say(Lines.say('local', settings.name));
    else if (r < 0.8) say(Lines.say('slang', settings.name));
    else say(Lines.say('idle', settings.name));
  }

  /* ---------- one scheduler with an adaptive frame rate ---------- */
  let last = performance.now(), timer = null, raf = null;
  function fpsFor() {
    const busy = S.state === 'drag' || S.state === 'fall' || S.state === 'jump' || performance.now() < S.talkUntil || S.state === 'wave';
    let ms = busy ? 0 : S.state === 'walk' ? 1000 / 30 : 1000 / 10;
    if (S.state === 'idle' && !busy && document.hidden) ms = 1000 / 3;
    return onBattery && ms ? ms * 1.5 : ms;
  }
  function schedule() {
    clearTimeout(timer); cancelAnimationFrame(raf);
    const ms = fpsFor();
    if (ms === 0) raf = requestAnimationFrame(tick);
    else timer = setTimeout(() => { raf = requestAnimationFrame(tick); }, ms);
  }
  function wake() { schedule(); }

  function tick(now) {
    const k = Math.min(4, (now - last) / 16.67); // frame-time factor: same speed at any fps
    last = now;
    if (settings.visible === false) { canvas.hidden = true; bubble.hidden = true; timer = setTimeout(() => requestAnimationFrame(tick), 1000); return; }
    canvas.hidden = false;

    if (now > S.nextBlink) { S.blinkUntil = now + 140; S.nextBlink = now + rand(2500, 6000); }

    switch (S.state) {
      case 'walk': {
        const speed = 1.1 * k;
        S.x += S.dir * speed;
        S.frameT += k;
        if (S.frameT > 8) { S.frame ^= 1; S.frameT = 0; }
        if ((S.dir > 0 && S.x >= S.target) || (S.dir < 0 && S.x <= S.target)) { S.state = 'idle'; S.stateUntil = now + rand(2000, 6000); }
        break;
      }
      case 'idle': case 'wave':
        if (now > S.stateUntil) pickNext(now);
        break;
      case 'jump': case 'fall':
        S.vy += 0.55 * k; S.y += S.vy * k;
        if (S.y >= floorY()) { S.y = floorY(); S.vy = 0; if (S.state === 'fall') say(Lines.say('landed')); S.state = 'idle'; S.stateUntil = now + 2500; }
        break;
      case 'drag': break;
    }
    if (S.state !== 'drag' && S.state !== 'jump' && S.state !== 'fall') S.y = floorY();
    S.x = Math.max(geo.left, Math.min(geo.right - CW, S.x));
    if (now > S.nextThought && S.state !== 'drag') { thought(); scheduleThought(now); }

    draw(now);
    schedule();
  }

  /* ---------- pointer: hover decides click-through ---------- */
  function hitRafiq(x, y) { return x >= S.x + 14 && x <= S.x + CW - 14 && y >= S.y + 10 && y <= S.y + CH; }
  function hitBubble(x, y) { if (bubble.hidden) return false; const r = bubble.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }
  function onCursor(x, y) {
    if (S.state === 'drag') { S.x = x - S.dragOff.x; S.y = y - S.dragOff.y; draw(performance.now()); return; }
    const over = hitRafiq(x, y) || hitBubble(x, y);
    if (over !== S.hover) {
      S.hover = over;
      bridge && bridge.send('mouse', over);
      bridge && bridge.send('poll-rate', over ? 'fast' : 'normal');
    }
  }
  let downAt = null;
  canvas.addEventListener('mousedown', (e) => { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  window.addEventListener('mousemove', (e) => {
    if (!bridge) onCursor(e.clientX, e.clientY);
    if (downAt && S.state !== 'drag' && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6) {
      S.state = 'drag'; S.dragOff = { x: downAt.x - S.x, y: downAt.y - S.y };
      bridge && bridge.send('poll-rate', 'fast');
      say(Lines.say('drag'));
    }
    if (S.state === 'drag' && !bridge) onCursor(e.clientX, e.clientY);
  });
  window.addEventListener('mouseup', () => {
    if (S.state === 'drag') { S.state = 'fall'; S.vy = 0; downAt = null; wake(); return; }
    if (downAt) { // a click: jump and say hi
      S.state = 'jump'; S.vy = -7; say(Lines.say('hello', settings.name)); wake();
    }
    downAt = null;
  });

  /* ---------- boot ---------- */
  function applyGeometry(g) { geo = g; if (S.state !== 'drag') S.y = floorY(); S.lastKey = ''; draw(performance.now()); }
  async function boot() {
    if (bridge) {
      try { settings = { ...settings, ...(await bridge.invoke('settings:get')) }; } catch {}
      try { onBattery = (await bridge.invoke('power:get')).onBattery; } catch {}
      bridge.on('geometry', applyGeometry);
      bridge.on('cursor', (p) => onCursor(p.x, p.y));
      bridge.on('power', (p) => { onBattery = !!p.onBattery; });
      bridge.on('settings', (s) => { settings = { ...settings, ...s }; look = A.makeLook(settings.look); S.lastKey = ''; wake(); });
    } else {
      const fit = () => applyGeometry({ width: innerWidth, height: innerHeight, floor: innerHeight - 48, left: 0, right: innerWidth });
      addEventListener('resize', fit); fit();
    }
    look = A.makeLook(settings.look);
    S.x = (geo.right - geo.left) * 0.6; S.y = floorY();
    const now = performance.now();
    S.nextThought = now + 4000; S.stateUntil = now + 1500;
    setTimeout(() => say(Lines.say('hello', settings.name)), 800);
    schedule();
  }
  window.__rafiq = { S, say, setLook: (l) => { look = A.makeLook(l); S.lastKey = ''; } }; // for testing
  boot();
})();
