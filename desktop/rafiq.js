/* rafiq.js: her brain. A small state machine (idle, walk, talk, jump, drag, fall, eat, focus) with
   an adaptive frame rate, time-based movement, repaint-only-on-change and hover-based click-through.
   Works inside Electron (window.rafiqBridge) and in a plain browser for testing. */
(function () {
  const A = window.RafiqArt, Lines = window.RafiqLines, Food = window.RafiqFood, Voice = window.RafiqVoice, Buddies = window.RafiqBuddies;
  const bridge = window.rafiqBridge || null;
  const SCALE = 2, CW = A.W * SCALE, CH = A.H * SCALE;
  const FEET = 1 * SCALE; // pixels below the shoes inside the canvas

  const $ = (id) => document.getElementById(id);
  const canvas = $('rafiq'), bubble = $('bubble'), bubbleText = $('bubble-text'), sign = $('sign');
  const vcanvas = $('visitor'), vbubble = $('vbubble'), vbubbleText = $('vbubble-text');
  const vctx = vcanvas.getContext('2d');
  const Scene = window.RafiqScene.create($('fx'));
  const pcanvas = $('pet'), pctx = pcanvas.getContext('2d');
  pcanvas.width = A.W; pcanvas.height = A.H;
  const P = { x: -999, dir: 1, frame: 0, frameT: 0, lastKey: '', hop: 0 }; // her pet
  vcanvas.width = A.W; vcanvas.height = A.H;
  const ctx = canvas.getContext('2d');
  canvas.width = A.W; canvas.height = A.H;

  let settings = { name: 'Rafiq', look: A.DEFAULT_LOOK, outfit: 'auto', chatty: 'normal', voiceMode: 'soft', dialects: ['en', 'ps'], visible: true, weekend: [4, 5], city: { name: 'Bethlehem' } };
  let look = A.makeLook(settings.look);
  let geo = { width: innerWidth, height: innerHeight, floor: innerHeight, left: 0, right: innerWidth };
  let onBattery = false, weather = null, account = null;

  /* ---------- state ---------- */
  const S = {
    state: 'idle', x: 200, y: 0, vx: 0, vy: 0, dir: 1, target: null,
    frame: 0, frameT: 0, blinkUntil: 0, nextBlink: 0, talkUntil: 0, nextThought: 0, stateUntil: 0,
    dragOff: null, lastKey: '', hover: false,
    food: null,      // { key, start }
    focusUntil: 0,   // focus mode end (ms epoch)
    focusMin: 0,
    away: null,      // { to, until, phase: 'out' | 'gone' | 'in' } while visiting a friend
  };
  // a friend's Rafiq visiting you
  const V = { on: false, x: 0, dir: 1, state: 'enter', frame: 0, frameT: 0, look: null, outfit: 'usual', until: 0, lastKey: '', timers: [] };
  const floorY = () => geo.floor - CH + FEET;
  const userName = () => (account && account.name) || '';
  const focusing = () => S.focusUntil > Date.now();
  const eatingNow = () => S.state === 'eat';

  /* ---------- outfit: auto by time, day and weather ---------- */
  function currentOutfit() {
    if (settings.outfit && settings.outfit !== 'auto') return settings.outfit;
    const d = new Date(), h = d.getHours(), day = d.getDay();
    if (h >= 23 || h < 6) return 'pajamas';
    const ew = Scene.weather || weather;
    if (ew && ew.kind === 'rain') return 'rain';
    if (ew && (ew.kind === 'snow' || ew.kind === 'cold' || ew.temp <= 10)) return 'winter';
    if (ew && ew.temp >= 30 && ((settings.weekend || []).includes(day) || Scene.previewing)) return 'beach';
    if (day === 5) return 'friday';
    if (focusing()) return 'usual';
    return day % 2 ? 'usual' : 'hoodie';
  }

  /* ---------- drawing (only when something visible changed) ---------- */
  function draw(now) {
    const blink = now < S.blinkUntil;
    const talk = now < S.talkUntil && Math.floor(now / 140) % 2 === 0;
    const eating = S.food && S.state === 'eat';
    const bites = eating ? Math.min(3, Math.floor((now - S.food.start) / 900)) : 0;
    const pose = S.state === 'walk' ? { name: 'walk', frame: S.frame }
      : S.state === 'drag' ? { name: 'armsUp' }
      : S.state === 'jump' ? { name: 'armsUp' }
      : S.state === 'wave' ? { name: 'wave' }
      : eating ? { name: 'eat', talk: Math.floor(now / 220) % 2 === 0, blink }
      : focusing() && S.state === 'idle' ? { name: 'laptop', blink }
      : S.state === 'idle' && Scene.kind === 'rain' ? { name: 'umbrella', blink, talk, smile: !talk }
      : { name: 'stand', blink, talk, smile: !talk };
    const outfit = currentOutfit();
    const key = [outfit, pose.name, pose.frame, blink, talk, pose.talk, bites, S.state === 'wave' ? Math.floor(now / 300) % 2 : 0].join('|');
    if (S.state === 'sunbathe') {
      if (S.lastKey !== 'sunbathe|' + outfit) { A.renderPerson(ctx, look, outfit, { name: 'sleep' }, 0, { lying: true }); S.lastKey = 'sunbathe|' + outfit; }
    } else if (key !== S.lastKey) {
      A.renderPerson(ctx, look, outfit, pose, Math.floor(now / 300));
      if (eating) Food.draw(ctx, S.food.key, A.OX + 10, A.OY + 16, 1, bites);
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
    drawVisitor(now);
    drawPet(now);
    // focus sign: a little countdown board above her (hidden while she talks)
    if (focusing() && bubble.hidden) {
      const left = Math.max(0, S.focusUntil - Date.now());
      const txt = `${String(Math.floor(left / 60000)).padStart(2, '0')}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`;
      if (sign.textContent !== txt) sign.textContent = txt;
      sign.hidden = false;
      sign.style.transform = `translate3d(${Math.round(S.x + CW / 2 - sign.offsetWidth / 2)}px, ${Math.round(S.y - sign.offsetHeight + 6)}px, 0)`;
    } else if (!sign.hidden) sign.hidden = true;
  }

  /* ---------- speech bubble: types out letter by letter, then she speaks it ---------- */
  let typing = null;
  function say(text, ms, opts) {
    if (!text) return;
    clearTimeout(typing);
    bubble.hidden = false;
    bubbleText.textContent = '';
    bubbleText.dir = 'auto';
    const mode = settings.voiceMode || 'soft';
    Voice.speak(text, mode, { linked: !!account, cache: !(opts && opts.live) });
    let i = 0;
    const step = () => {
      bubbleText.textContent = text.slice(0, ++i);
      if (mode === 'soft' && i % 3 === 0 && /\S/.test(text[i - 1] || '')) Voice.pop();
      if (i < text.length) typing = setTimeout(step, 30);
      else typing = setTimeout(() => { bubble.hidden = true; }, ms || Math.max(2600, text.length * 75));
    };
    step();
    S.talkUntil = performance.now() + text.length * 30 + 300;
    wake();
  }

  /* ---------- behaviour ---------- */
  const rand = (a, b) => a + Math.random() * (b - a);
  const chattyGap = () => ({ quiet: [120, 240], normal: [40, 90], chatty: [15, 30] }[settings.chatty] || [40, 90]).map((s) => s * 1000);
  function scheduleThought(now) { const [a, b] = chattyGap(); S.nextThought = now + rand(a, b); }
  function pickNext(now) {
    const r = Math.random();
    if (focusing()) { S.state = 'idle'; S.stateUntil = now + 10000; return; } // stays put and "works" with you
    if (V.on) { S.state = 'idle'; S.stateUntil = now + 4000; S.dir = V.x > S.x ? 1 : -1; return; } // hosting
    if (Scene.kind === 'beach' && Scene.towelX != null && r < 0.35) { // walk to the towel and lie in the sun
      S.state = 'walk'; S.target = Math.max(geo.left, Scene.towelX - 8); S.dir = S.target > S.x ? 1 : -1; S.toTowel = true; return;
    }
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

  // once-per-period moments (morning, night, weekend), remembered across restarts
  function once(key, periodKey) {
    const k = 'rafiq-once-' + key;
    try { if (localStorage.getItem(k) === periodKey) return false; localStorage.setItem(k, periodKey); } catch {}
    return true;
  }
  function momentLine() {
    const d = new Date(), h = d.getHours(), day = d.toDateString();
    const vars = { name: userName(), city: settings.city.name, temp: weather ? weather.temp : '' };
    if (h >= 6 && h < 11 && once('morning', day)) return Lines.say('morning', userName(), vars);
    if ((h >= 0 && h < 4 || h === 23 && d.getMinutes() >= 30) && once('night', day + h)) return Lines.say('night', userName(), vars);
    if ((settings.weekend || []).includes(d.getDay()) && once('weekend', day)) return Lines.say('weekend', userName(), vars);
    if (account && account.nextTask && Math.random() < 0.35) return Lines.say('nextTask', userName(), { task: account.nextTask });
    if (account && account.sparks && Math.random() < 0.1) return Lines.say('sparks', userName(), { sparks: account.sparks });
    if (Math.random() < 0.08) return Lines.say('hungry', userName());
    return null;
  }
  function thought() {
    if (focusing() || V.on || S.away) return; // quiet while you focus, host or she's out
    const m = momentLine();
    if (m) return say(m);
    if (dropIn()) return;
    if (petBuddy() && Math.random() < 0.08) return say(`${buddyName(petBuddy())}, stop chasing my cursor!`);
    const r = Math.random();
    if (r < 0.15) {
      const [q, a] = Lines.joke();
      say(q, 2600); setTimeout(() => say(a + (Math.random() < 0.3 ? ' Ba dum tss.' : ''), 3200), 3200);
    } else if (r < 0.8) say(Lines.dialect(settings.dialects, userName()));
    else say(Lines.say('idle', userName()));
  }

  /* ---------- snacks ---------- */
  function feed(key) {
    if (!Food.SNACKS[key]) return;
    S.food = { key, start: performance.now() };
    S.state = 'eat'; S.stateUntil = performance.now() + 3600;
    const opts = Food.SNACKS[key].say;
    say(opts[Math.floor(Math.random() * opts.length)]);
  }

  /* ---------- focus mode ---------- */
  let focusTimer = null;
  function setFocus(f) {
    const was = focusing();
    S.focusUntil = f && f.until ? f.until : 0;
    clearTimeout(focusTimer);
    if (focusing()) {
      S.focusMin = f.minutes || Math.round((S.focusUntil - Date.now()) / 60000);
      if (!was) { S.state = 'idle'; S.stateUntil = 0; say(Lines.say('focusStart', userName(), { min: S.focusMin }), 2400); }
      focusTimer = setTimeout(() => { S.focusUntil = 0; S.state = 'wave'; S.stateUntil = performance.now() + 2400; say(Lines.say('focusEnd', userName(), { min: S.focusMin })); }, S.focusUntil - Date.now());
    } else if (was) { say('Okay, focus off.', 1800); }
    S.lastKey = ''; wake();
  }

  /* ---------- visits: she goes to a friend's desktop ---------- */
  function goVisit(v) {
    S.away = { to: v.to, until: v.until, phase: 'out' };
    S.state = 'walk'; S.dir = S.x - geo.left < geo.right - S.x ? -1 : 1;
    say(Lines.say('visitGo', userName(), { to: v.to }), 2600);
    wake();
  }
  function tickAway(now, k) {
    const a = S.away; if (!a) return;
    if (a.phase === 'out') {
      if (now < S.talkUntil + 800) { S.state = 'idle'; return; } // finish the sentence, then go
      S.state = 'walk'; S.x += S.dir * 1.6 * k; S.frameT += k; if (S.frameT > 8) { S.frame ^= 1; S.frameT = 0; }
      if (S.x < geo.left - CW || S.x > geo.right) { a.phase = 'gone'; canvas.hidden = true; bubble.hidden = true; }
    } else if (a.phase === 'gone') {
      canvas.hidden = true;
      if (Date.now() > a.until) { a.phase = 'in'; S.dir = -S.dir; canvas.hidden = false; a.target = S.dir > 0 ? geo.left + 120 : geo.right - CW - 120; }
    } else if (a.phase === 'in') {
      S.state = 'walk'; S.x += S.dir * 1.6 * k; S.frameT += k; if (S.frameT > 8) { S.frame ^= 1; S.frameT = 0; }
      if ((S.dir > 0 && S.x >= a.target) || (S.dir < 0 && S.x <= a.target)) {
        S.away = null; S.state = 'wave'; S.stateUntil = now + 2000;
        say(Lines.say('visitBack', userName(), { to: a.to }));
      }
    }
  }

  /* ---------- visits: a friend's Rafiq comes to yours ---------- */
  function vsay(text, ms) {
    vbubble.hidden = false; vbubbleText.textContent = text; vbubbleText.dir = 'auto';
    if ((settings.voiceMode || 'soft') === 'soft') Voice.pop();
    V.talkUntil = performance.now() + Math.max(2600, text.length * 75);
    later(() => { vbubble.hidden = true; }, ms || Math.max(2600, text.length * 75));
  }
  const later = (f, ms) => V.timers.push(setTimeout(f, ms));
  function startVisit(v) {
    if (V.on || S.away || focusing()) return;
    const animal = v.buddy && v.buddy.kind !== 'person' ? v.buddy.kind : null;
    Object.assign(V, { on: true, state: 'enter', animal, look: animal ? null : A.makeLook(v.look || {}), outfit: v.outfit || 'usual', until: Date.now() + (v.stayMs || 120000), lastKey: '', timers: [], v });
    const fromLeft = S.x > (geo.left + geo.right) / 2;
    V.x = fromLeft ? geo.left - CW : geo.right; V.dir = fromLeft ? 1 : -1;
    V.target = fromLeft ? S.x - CW - 10 : S.x + CW + 10;
    S.state = 'idle'; S.stateUntil = performance.now() + 4000;
    vcanvas.hidden = false; wake();
  }
  function arrive() {
    const v = V.v, friend = v.name || 'your friend';
    S.dir = V.x > S.x ? 1 : -1;
    let t = 0;
    const line = (who, text, gap) => { later(() => (who === 'v' ? vsay(text) : say(text, 2600, { live: true })), t); t += gap || 3200; };
    if (v.buddy) return buddyChat(v, line, () => t);
    line('v', `Knock knock! I’m ${v.companion || 'Rafiq'}, ${friend}’s Rafiq!`);
    line('h', Lines.say('hostHello', userName()));
    if (v.message) line('v', `${friend} says: “${v.message}”`, 3800);
    line('v', `${friend} sent you ${v.gift || 3} Sparks ✨`);
    line('h', Lines.say('hostThanks', userName(), { friend }), 4000);
    // small talk until it's time to go
    const chats = Lines.VISIT_CHATS.slice().sort(() => Math.random() - 0.5);
    for (let i = 0; i < chats.length && t < (V.until - Date.now()) - 12000; i++) {
      t += 9000;
      chats[i].forEach(([who, text]) => line(who, text, 3000));
    }
    later(leave, Math.max(t + 1500, V.until - Date.now()));
  }
  /* a buddy (cousin, friend, animal, delivery) dropping by: their own little script */
  function buddyChat(v, line, now) {
    const b = v.buddy, fill = (s) => s.replace(/\{name\}/g, userName() || 'habibti');
    const scripts = (Buddies.SCRIPTS[b.role] || Buddies.SCRIPTS.friend);
    const script = scripts[Math.floor(Math.random() * scripts.length)];
    if (b.kind === 'person' && b.role !== 'delivery') line('v', `Hi! It’s ${v.name}!`);
    if (b.kind !== 'person') line('h', `${v.name}! Ahlan!`);
    script.forEach((text, i) => line(i % 2 ? 'h' : 'v', fill(text).replace(/\b(Lulu|Zaatar|Kaak|Bolt)\b/, v.name)));
    if (b.brings === 'food') later(() => feed(['ramen', 'shawarma', 'pizza', 'falafel'][Math.floor(Math.random() * 4)]), now() + 3600);
    later(leave, now() + (b.brings === 'food' ? 2000 : 1500));
  }
  const SOUNDS = { kitten: 'Mew!', dog: 'Woof!', pigeon: 'Coo!', robot: 'BEEP. GOODBYE.' };
  function leave() {
    if (!V.on || V.state === 'leave') return;
    const nm = V.v && V.v.name;
    vsay(V.animal ? SOUNDS[V.animal] : Lines.say('visitBye', userName()), 2400);
    later(() => say(V.v && V.v.buddy ? `Bye ${nm}!` : Lines.say('hostBye', userName()), 2400, { live: true }), 1500);
    later(() => { V.state = 'leave'; V.dir = V.x > S.x ? 1 : -1; }, 3200);
  }
  function endVisit() { V.timers.forEach(clearTimeout); V.timers = []; V.on = false; vcanvas.hidden = true; vbubble.hidden = true; }
  function tickVisitor(now, k) {
    if (!V.on) return;
    if (focusing() && V.state !== 'leave') { V.timers.forEach(clearTimeout); V.timers = []; vsay('Oh, you’re focusing! I’ll go. Bye!', 2000); V.state = 'leave'; V.dir = V.x > S.x ? 1 : -1; }
    if (V.state === 'enter' || V.state === 'leave') {
      V.x += V.dir * 1.3 * k; V.frameT += k; if (V.frameT > 8) { V.frame ^= 1; V.frameT = 0; }
      if (V.state === 'enter' && ((V.dir > 0 && V.x >= V.target) || (V.dir < 0 && V.x <= V.target))) { V.state = 'stay'; V.dir = S.x > V.x ? 1 : -1; arrive(); }
      if (V.state === 'leave' && (V.x < geo.left - CW - 5 || V.x > geo.right + 5)) endVisit();
    }
  }
  function drawVisitor(now) {
    if (!V.on) return;
    const talk = now < (V.talkUntil || 0) && Math.floor(now / 140) % 2 === 0;
    const pose = V.state === 'stay' ? { name: 'stand', talk, smile: !talk, blink: now < S.blinkUntil } : { name: 'walk', frame: V.frame };
    const key = [V.animal, V.outfit, pose.name, pose.frame, talk, pose.blink].join('|');
    if (key !== V.lastKey) { if (V.animal) A.drawAnimal(vctx, V.animal, { frame: V.state === 'stay' ? 0 : V.frame, blink: pose.blink }, 0); else A.renderPerson(vctx, V.look, V.outfit, pose, 0); V.lastKey = key; }
    const y = floorY();
    vcanvas.style.transform = `translate3d(${Math.round(V.x)}px, ${Math.round(y)}px, 0) scaleX(${V.dir < 0 ? -1 : 1})`;
    if (!vbubble.hidden) {
      const bw = vbubble.offsetWidth;
      const bx = Math.max(geo.left + 8, Math.min(geo.right - bw - 8, V.x + CW / 2 - bw / 2));
      vbubble.style.transform = `translate3d(${Math.round(bx)}px, ${Math.round(y - vbubble.offsetHeight - 2)}px, 0)`;
      vbubble.style.setProperty('--tail', `${Math.round(V.x + CW / 2 - bx - 8)}px`);
    }
  }

  /* ---------- buddies: call them over, they drop by, and a pet that lives with her ---------- */
  const buddyName = (b) => ((settings.buddyNames || {})[b.id] || b.name);
  const petBuddy = () => (settings.pet ? Buddies.BUDDIES.find((b) => b.id === settings.pet && b.kind !== 'person') : null);
  function callBuddy(id) {
    const b = Buddies.BUDDIES.find((x) => x.id === id);
    if (!b || V.on || S.away || focusing()) { if (focusing()) say('After your focus session!', 2200); else if (V.on) say('One guest at a time!', 2200); return; }
    startVisit({ buddy: b, name: buddyName(b), look: b.look, outfit: b.outfit, stayMs: 60000 });
  }
  function dropIn() {
    if (settings.buddiesDropIn === false || V.on || S.away) return false;
    let last = 0; try { last = Number(localStorage.getItem('rafiq-dropin')) || 0; } catch {}
    if (Date.now() - last < 45 * 60000 || Math.random() > 0.12) return false;
    const pool = Buddies.BUDDIES.filter((b) => b.id !== settings.pet);
    try { localStorage.setItem('rafiq-dropin', String(Date.now())); } catch {}
    callBuddy(pool[Math.floor(Math.random() * pool.length)].id);
    return true;
  }
  function tickPet(now, k) {
    const b = petBuddy();
    const gone = !b || settings.visible === false || (S.away && S.away.phase === 'gone') || S.state === 'sunbathe' && false;
    if (gone) { if (!pcanvas.hidden) pcanvas.hidden = true; P.x = -999; return; }
    pcanvas.hidden = false;
    const target = S.x + (S.dir > 0 ? -CW * 0.5 : CW * 0.5);
    if (P.x === -999) P.x = target;
    const d = target - P.x;
    if (Math.abs(d) > 8) { P.dir = d > 0 ? 1 : -1; P.x += P.dir * Math.min(Math.abs(d), 1.5 * k); P.frameT += k; if (P.frameT > 7) { P.frame ^= 1; P.frameT = 0; } P.moving = true; }
    else { P.moving = false; P.dir = S.x > P.x ? 1 : -1; }
  }
  function drawPet(now) {
    const b = petBuddy(); if (!b || pcanvas.hidden) return;
    const blink = now < S.blinkUntil;
    const key = [b.kind, P.moving ? P.frame : 's', blink].join('|');
    if (key !== P.lastKey) { A.drawAnimal(pctx, b.kind, { frame: P.moving ? P.frame : 0, blink }, 0); P.lastKey = key; }
    pcanvas.style.transform = `translate3d(${Math.round(P.x)}px, ${Math.round(floorY())}px, 0) scaleX(${P.dir < 0 ? -1 : 1})`;
  }

  /* ---------- weather and battery ---------- */
  const SCENE_LINE = { rain: 'rain', snow: 'cold', beach: 'hot', night: 'starry', cloudy: 'cloudy', fog: 'foggy', wind: 'windy' };
  function previewScene(k) {
    Scene.setPreview(k); S.lastKey = ''; wake();
    const line = SCENE_LINE[k];
    if (line) setTimeout(() => say(Lines.say(line, userName(), { city: settings.city.name, temp: (Scene.weather || {}).temp })), 600);
  }
  function onWeather(w) {
    const changed = !weather || weather.kind !== w.kind;
    weather = w; S.lastKey = ''; Scene.setWeather(w);
    if (changed && !focusing()) setTimeout(() => say(Lines.say(w.kind === 'snow' ? 'cold' : w.kind, userName(), { city: w.city, temp: w.temp })), 6000);
  }
  if (navigator.getBattery) navigator.getBattery().then((b) => {
    let warned = 1;
    const check = () => {
      if (b.charging) { if (warned < 1) say(Lines.say('charging')); warned = 1; return; }
      const pct = Math.round(b.level * 100);
      if (pct <= 10 && warned > 0.1) { warned = 0.1; say(Lines.say('batteryLow', '', { pct })); }
      else if (pct <= 20 && warned > 0.2) { warned = 0.2; say(Lines.say('batteryLow', '', { pct })); }
    };
    b.addEventListener('levelchange', check); b.addEventListener('chargingchange', check); check();
  }).catch(() => {});

  /* ---------- one scheduler with an adaptive frame rate ---------- */
  let last = performance.now(), timer = null, raf = null;
  function fpsFor() {
    const busy = V.on || (S.away && S.away.phase !== 'gone') || S.state === 'drag' || S.state === 'fall' || S.state === 'jump' || S.state === 'eat' || performance.now() < S.talkUntil || S.state === 'wave';
    let ms = busy ? 0 : S.state === 'walk' ? 1000 / 30 : Scene.active ? 1000 / 20 : focusing() ? 1000 / 4 : 1000 / 10;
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
    if (settings.visible === false) { canvas.hidden = true; bubble.hidden = true; sign.hidden = true; $('fx').hidden = true; pcanvas.hidden = true; Voice.stop(); timer = setTimeout(() => requestAnimationFrame(tick), 1000); return; }
    canvas.hidden = false;

    if (now > S.nextBlink) { S.blinkUntil = now + 140; S.nextBlink = now + rand(2500, 6000); }

    switch (S.state) {
      case 'walk': {
        if (S.away) break; // tickAway moves her
        const speed = 1.1 * k;
        S.x += S.dir * speed;
        S.frameT += k;
        if (S.frameT > 8) { S.frame ^= 1; S.frameT = 0; }
        if ((S.dir > 0 && S.x >= S.target) || (S.dir < 0 && S.x <= S.target)) {
          if (S.toTowel && Scene.kind === 'beach') { S.toTowel = false; S.state = 'sunbathe'; S.stateUntil = now + rand(20000, 40000); if (Math.random() < 0.6) say(Lines.say('sunbathe', userName())); }
          else { S.state = 'idle'; S.stateUntil = now + rand(2000, 6000); }
          S.toTowel = false;
        }
        break;
      }
      case 'sunbathe':
        if (now > S.stateUntil || Scene.kind !== 'beach' || focusing()) { S.state = 'idle'; S.stateUntil = now + 3000; S.lastKey = ''; }
        break;
      case 'eat':
        if (now > S.stateUntil) { S.food = null; S.state = 'idle'; S.stateUntil = now + 2500; S.lastKey = ''; }
        break;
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
    if (!S.away) S.x = Math.max(geo.left, Math.min(geo.right - CW, S.x));
    tickAway(now, k); tickVisitor(now, k); tickPet(now, k);
    Scene.frame(now, k, { x: S.x, dir: S.dir, w: CW, umbrella: S.state === 'idle' && Scene.kind === 'rain' && !focusing() && !eatingNow(), visible: !(S.away && S.away.phase === 'gone') });
    if (Scene.snowman && !S.saidSnowman) { S.saidSnowman = true; if (!focusing() && !V.on) say(Lines.say('snowman', userName())); }
    if (!Scene.snowman) S.saidSnowman = false;
    if (now > S.nextThought && S.state !== 'drag') { thought(); scheduleThought(now); }

    draw(now);
    schedule();
  }

  /* ---------- pointer: hover decides click-through ---------- */
  function hitRafiq(x, y) { if (S.away) return false; return x >= S.x + 14 && x <= S.x + CW - 14 && y >= S.y + 10 && y <= S.y + CH; }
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
  let downAt = null, lastClick = 0;
  canvas.addEventListener('mousedown', (e) => { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  bubble.addEventListener('click', () => bridge && bridge.send('panel:open', 'talk')); // click the bubble to answer her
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
    if (downAt) {
      const now = performance.now();
      if (now - lastClick < 400) { bridge && bridge.send('panel:open', 'talk'); lastClick = 0; } // double-click: talk to her
      else { lastClick = now; S.state = 'jump'; S.vy = -7; say(Lines.say('hello', userName())); wake(); }
    }
    downAt = null;
  });

  /* ---------- boot ---------- */
  function applyGeometry(g) { geo = g; Scene.resize(g.width, g.floor); if (S.state !== 'drag') S.y = floorY(); S.lastKey = ''; draw(performance.now()); }
  async function boot() {
    if (bridge) {
      try { settings = { ...settings, ...(await bridge.invoke('settings:get')) }; } catch {}
      try { onBattery = (await bridge.invoke('power:get')).onBattery; } catch {}
      bridge.on('geometry', applyGeometry);
      bridge.on('cursor', (p) => onCursor(p.x, p.y));
      bridge.on('power', (p) => { onBattery = !!p.onBattery; Scene.setLowPower(onBattery); });
      bridge.on('settings', (s) => {
        const outfitChanged = s.outfit !== settings.outfit;
        settings = { ...settings, ...s }; look = A.makeLook(settings.look); S.lastKey = ''; Scene.setEnabled(settings.scenes);
        if (outfitChanged && settings.visible !== false) { S.state = 'wave'; S.stateUntil = performance.now() + 1600; say(settings.outfit === 'auto' ? 'I’ll dress for the weather!' : 'New fit. How do I look?', 2200); }
        wake();
      });
      bridge.on('feed', feed);
      bridge.on('say', (t) => { S.state = 'idle'; S.stateUntil = performance.now() + 6000; say(t, Math.max(4000, t.length * 85), { live: true }); });
      bridge.on('focus', setFocus);
      bridge.on('weather', onWeather);
      bridge.on('account', (a) => { account = a; });
      bridge.on('visitor', startVisit);
      bridge.on('buddy', callBuddy);
      bridge.on('scene-preview', previewScene);
      bridge.on('away', goVisit);
      bridge.on('visit-back', () => {});
      bridge.on('moment', (m) => { if (m && Lines.LINES[m.key]) say(Lines.say(m.key, userName(), m.vars)); });
    } else {
      const fit = () => applyGeometry({ width: innerWidth, height: innerHeight, floor: innerHeight - 48, left: 0, right: innerWidth });
      addEventListener('resize', fit); fit();
    }
    look = A.makeLook(settings.look); Scene.setEnabled(settings.scenes); Scene.setLowPower(onBattery);
    S.x = (geo.right - geo.left) * 0.6; S.y = floorY();
    const now = performance.now();
    S.nextThought = now + 6000; S.stateUntil = now + 1500;
    setTimeout(() => say(Lines.say('hello', userName())), 800);
    schedule();
  }
  window.__rafiq = { S, V, P, callBuddy, Scene, previewScene, say, feed, setFocus, onWeather, startVisit, goVisit, setLook: (l) => { look = A.makeLook(l); S.lastKey = ''; } }; // for testing
  boot();
})();
