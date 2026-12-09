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
  const F = window.RafiqFurniture;
  const fB = $('furnB'), fF = $('furnF'), chuteC = $('chute'), knockBox = $('knock');
  const fbx = fB.getContext('2d'), ffx = fF.getContext('2d'), chx = chuteC.getContext('2d');
  fB.width = fF.width = F.FW; fB.height = fF.height = F.FH; chuteC.width = 48; chuteC.height = 30;
  let appInfo = null, idleSec = 0, knocking = null, furnKey = '';

  let settings = { name: 'Rafiq', look: A.DEFAULT_LOOK, outfit: 'auto', chatty: 'normal', voiceMode: 'soft', dialects: ['en', 'ps'], visible: true, weekend: [4, 5], city: null };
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
    spot: 'none',    // furniture she's at: desk | bed | sofa | breakfast | none
    wakeUntil: 0,    // you woke her up (bed / sofa) until then
    perch: null,     // { rect } while she sits on top of the window you're using
    chute: false,    // parachute open while falling
  };
  // a friend's Rafiq visiting you
  const V = { on: false, x: 0, dir: 1, state: 'enter', frame: 0, frameT: 0, look: null, outfit: 'usual', until: 0, lastKey: '', timers: [] };
  const floorY = () => geo.floor - CH + FEET;
  const groundY = () => (S.perch ? S.perch.rect.y - CH + FEET : floorY()); // where her feet rest right now
  const sinkY = () => (F.SINK[S.spot] || 0) * SCALE + (S.spot === 'bed' ? 14 : 0);
  const userName = () => (account && account.name) || '';
  const focusing = () => S.focusUntil > Date.now();
  const eatingNow = () => S.state === 'eat';
  const applyGender = () => Lines.setGender && Lines.setGender({ me: (settings.look && settings.look.gender) === 'male' ? 'male' : 'female', u: (settings.you && settings.you.gender) === 'male' ? 'male' : 'female', hijab: !!(settings.look && settings.look.hijab) });

  /* ---------- moods: only her face changes (happy, calm, excited, proud, sleepy, worried, annoyed, sad) ---------- */
  let batteryPct = 100, charging = true;
  function setMood(m, ms) { S.mood = m; S.moodUntil = performance.now() + ms; S.lastKey = ''; wake(); }
  function moodNow(now) {
    if (S.moodUntil > now) return S.mood;
    const h = new Date().getHours();
    if (!charging && batteryPct <= 10) return 'worried';
    if (h >= 23 || h < 6 || (S.spot === 'sofa' && idleSec > 600)) return 'sleepy';
    if (focusing()) return 'calm';
    return 'happy';
  }

  /* ---------- what you're doing: study | work | fun | life (auto guesses from the app in front) ---------- */
  function modeNow() {
    const m = settings.mode || 'auto';
    if (m !== 'auto') return m;
    if (focusing()) return 'study';
    const c = appInfo && appInfo.cat;
    if (['game', 'video', 'music', 'social', 'shopping'].includes(c)) return 'fun';
    if (['meet', 'mail', 'sheets'].includes(c)) return 'work';
    if (['lms', 'lecture', 'pdf', 'slides', 'docs', 'code'].includes(c)) return (settings.you && settings.you.role === 'work') ? 'work' : 'study';
    return (settings.you && settings.you.role === 'work') ? 'work' : 'study';
  }

  /* ---------- outfit: auto by time, day and weather ---------- */
  function currentOutfit() {
    if (settings.outfit && settings.outfit !== 'auto') return settings.outfit;
    const d = new Date(), h = d.getHours(), day = d.getDay();
    if (h >= 23 || h < 6 || S.spot === 'bed' || S.spot === 'breakfast') return 'pajamas';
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
    sendHitboxes(now);
    const blink = now < S.blinkUntil;
    const talk = now < S.talkUntil && Math.floor(now / 140) % 2 === 0;
    const eating = S.food && S.state === 'eat';
    const bites = eating ? Math.min(3, Math.floor((now - S.food.start) / 900)) : 0;
    const dozing = S.spot === 'sofa' && idleSec > 900 && now > S.wakeUntil;
    const pose = S.state === 'walk' ? { name: 'walk', frame: S.frame }
      : S.chute ? { name: 'armsUp' }
      : S.state === 'spot' && S.spot === 'sofa' ? (dozing ? { name: 'stand', blink: true } : { name: 'phone', blink, talk })
      : S.state === 'spot' && S.spot === 'desk' ? (focusing() && !talk ? { name: Math.floor(now / 40000) % 4 === 3 ? 'coffee' : 'laptop', blink } : { name: 'stand', blink, talk, smile: !talk }) // studying with you
      : S.state === 'drag' ? { name: 'armsUp' }
      : S.state === 'jump' ? { name: 'armsUp' }
      : S.state === 'wave' ? { name: 'wave' }
      : eating ? { name: 'eat', talk: Math.floor(now / 220) % 2 === 0, blink }
      : focusing() && S.state === 'idle' ? { name: 'laptop', blink }
      : S.state === 'idle' && Scene.kind === 'rain' ? { name: 'umbrella', blink, talk, smile: !talk }
      : { name: 'stand', blink, talk, smile: !talk };
    pose.mood = moodNow(now);
    const outfit = currentOutfit();
    const key = [pose.mood, outfit, pose.name, pose.frame, pose.blink, blink, talk, pose.talk, bites, S.state === 'wave' ? Math.floor(now / 300) % 2 : 0].join('|');
    const inBed = S.state === 'spot' && S.spot === 'bed' && now > S.wakeUntil;
    if (S.state === 'sunbathe' || inBed) {
      const k2 = (inBed ? 'bed|' : 'sunbathe|') + outfit;
      if (S.lastKey !== k2) { A.renderPerson(ctx, look, outfit, { name: 'sleep' }, 0, { lying: true, pillow: inBed, blanket: inBed }); S.lastKey = k2; }
    } else if (key !== S.lastKey) {
      A.renderPerson(ctx, look, outfit, pose, Math.floor(now / 300));
      if (eating) Food.draw(ctx, S.food.key, A.OX + 10, A.OY + 16, 1, bites);
      S.lastKey = key;
    }
    canvas.style.transform = `translate3d(${Math.round(S.x + (inBed ? 14 : 0))}px, ${Math.round(S.y)}px, 0) scaleX(${S.dir < 0 && !inBed ? -1 : 1})`;
    drawFurniture(now);
    const clip = S.state === 'spot' && !inBed ? `inset(0 0 ${sinkY()}px 0)` : '';
    if (canvas.style.clipPath !== clip) canvas.style.clipPath = clip; // nothing pokes out under the furniture
    if (S.chute) {
      const ck = 'c' + Math.floor(now / 400) % 2;
      if (chuteC.dataset.k !== ck) { F.chute(chx, Math.floor(now / 400)); chuteC.dataset.k = ck; }
      chuteC.hidden = false;
      chuteC.style.transform = `translate3d(${Math.round(S.x)}px, ${Math.round(S.y - 60 + 30)}px, 0)`;
    } else if (!chuteC.hidden) chuteC.hidden = true;
    // bubble follows her head
    if (!bubble.hidden) {
      const bw = bubble.offsetWidth;
      let bx = S.x + CW / 2 - bw / 2;
      bx = Math.max(geo.left + 8, Math.min(geo.right - bw - 8, bx));
      bubble.style.transform = `translate3d(${Math.round(bx)}px, ${Math.round(S.y - bubble.offsetHeight - 2 - (S.chute ? 36 : 0))}px, 0)`;
      bubble.style.setProperty('--tail', `${Math.round(S.x + CW / 2 - bx - 8)}px`);
    }
    drawVisitor(now);
    drawPet(now);
    // focus sign: a little countdown board above her (hidden while she talks)
    if (focusing() && bubble.hidden) {
      const left = Math.max(0, S.focusUntil - Date.now());
      // halfway: a quiet thumbs-up on the board (she doesn't talk during focus)
      if (!S.halfDone && S.focusMin >= 20 && left <= S.focusMin * 30000) { S.halfDone = true; S.halfUntil = now + 6000; setMood('proud', 6000); }
      const txt = now < (S.halfUntil || 0) ? 'halfway ✓' : `${String(Math.floor(left / 60000)).padStart(2, '0')}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`;
      if (sign.textContent !== txt) sign.textContent = txt;
      sign.hidden = false;
      sign.style.transform = `translate3d(${Math.round(S.x + CW / 2 - sign.offsetWidth / 2)}px, ${Math.round(S.y - sign.offsetHeight + 6)}px, 0)`;
    } else if (!sign.hidden) sign.hidden = true;
  }

  /* ---------- speech bubble: types out letter by letter, then she speaks it ---------- */
  let typing = null;
  let answerUntil = 0; // an answer to your question stays up; her own chatter waits until it's gone
  const closeBtn = $('bubble-close');
  function closeAnswer() { answerUntil = 0; clearTimeout(typing); bubble.hidden = true; bubble.classList.remove('answer'); Voice.stop(); }
  function say(text, ms, opts) {
    if (!text) return;
    if (settings.visible === false) return; // hidden (movie, "hide for 1 hour"): she stays quiet
    if (knocking && !(opts && opts.knock)) return; // the knock stays until you answer
    const answer = !!(opts && opts.answer);
    if (!answer && !(opts && opts.knock) && !bubble.hidden && performance.now() < answerUntil) return; // don't cover your answer
    clearTimeout(typing);
    if (!(opts && opts.knock)) knockBox.hidden = true;
    bubble.hidden = false;
    bubble.classList.toggle('answer', answer);
    bubbleText.scrollTop = 0;
    // answers stay until you close them (or about 1s per 4 letters, 30s to 2 minutes, if you don't)
    answerUntil = answer ? performance.now() + Math.min(120000, Math.max(30000, text.length * 250)) : 0;
    bubbleText.textContent = '';
    bubbleText.dir = 'auto';
    const mode = settings.voiceMode || 'soft';
    Voice.speak(text, mode, { linked: !!account, cache: !(opts && opts.live) });
    let i = 0;
    const step = () => {
      bubbleText.textContent = text.slice(0, ++i);
      if (mode === 'soft' && i % 3 === 0 && /\S/.test(text[i - 1] || '')) Voice.pop();
      if (i < text.length) typing = setTimeout(step, answer ? 12 : 30);
      else if (answer) typing = setTimeout(closeAnswer, Math.max(0, answerUntil - performance.now()));
      else if (!(opts && opts.knock)) typing = setTimeout(() => { bubble.hidden = true; }, ms || Math.max(2600, text.length * 75));
    };
    step();
    S.talkUntil = performance.now() + Math.min(text.length * (answer ? 12 : 30), 8000) + 300;
    wake();
  }

  /* ---------- behaviour ---------- */
  const rand = (a, b) => a + Math.random() * (b - a);
  const chattyGap = () => ({ quiet: [120, 240], normal: [40, 90], chatty: [15, 30] }[settings.chatty] || [40, 90]).map((s) => s * 1000);
  function scheduleThought(now) { const [a, b] = chattyGap(); S.nextThought = now + rand(a, b); }
  const canPerch = () => {
    const a = appInfo, r = a && a.rect;
    return settings.climb !== false && settings.movement !== 'stay' && r && !a.maximized && !a.minimized && !a.fullscreen
      && r.w > 320 && r.y > 170 && r.y < geo.floor - 160 && r.x + r.w > geo.left + CW && r.x < geo.right - CW;
  };
  function pickNext(now) {
    const r = Math.random();
    if (focusing()) { S.state = 'idle'; S.stateUntil = now + 10000; return; } // stays put and "works" with you
    if (V.on) { S.state = 'idle'; S.stateUntil = now + 4000; S.dir = V.x > S.x ? 1 : -1; return; } // hosting
    if (settings.movement === 'stay') { // she stays where you put her
      const home = settings.stayX != null ? Math.max(geo.left, Math.min(geo.right - CW, settings.stayX)) : S.x;
      if (!S.perch && Math.abs(home - S.x) > 6) { S.state = 'walk'; S.target = home; S.dir = home > S.x ? 1 : -1; return; }
      if (r < 0.15) { S.state = 'wave'; S.stateUntil = now + 1600; } else { S.state = 'idle'; S.stateUntil = now + rand(4000, 10000); }
      return;
    }
    if (S.perch) { // on top of a window: stroll along it, sometimes jump down
      const pr = S.perch.rect;
      if (r < 0.12) { S.perch = null; startFall(); return; }
      if (r < 0.6) { S.state = 'walk'; S.target = rand(pr.x, pr.x + pr.w - CW); S.dir = S.target > S.x ? 1 : -1; return; }
      S.state = 'idle'; S.stateUntil = now + rand(3000, 9000); return;
    }
    if (canPerch() && r < 0.12) { // walk under your window, then jump up onto it
      const pr = appInfo.rect;
      S.state = 'walk'; S.target = Math.max(geo.left, Math.min(geo.right - CW, rand(pr.x + 10, pr.x + pr.w - CW - 10))); S.dir = S.target > S.x ? 1 : -1; S.toPerch = true; return;
    }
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
    const vars = { name: userName(), city: (settings.city && settings.city.name) || 'here', temp: weather ? weather.temp : '' };
    if (h >= 6 && h < 11 && once('morning', day)) return Lines.say('morning', userName(), vars);
    if ((h >= 0 && h < 4 || h === 23 && d.getMinutes() >= 30) && once('night', day + h)) return Lines.say('night', userName(), vars);
    if ((settings.weekend || []).includes(d.getDay()) && once('weekend', day)) return Lines.say('weekend', userName(), vars);
    const mode = modeNow();
    if (mode === 'fun' || mode === 'life') return Math.random() < 0.5 ? Lines.say(mode === 'fun' ? 'modeFun' : 'modeLife', userName()) : null; // no study talk
    if (mode === 'work' && Math.random() < 0.3) return Lines.say('modeWork', userName());
    if (account && account.nextTask && Math.random() < 0.35) return Lines.say('nextTask', userName(), { task: account.nextTask });
    if (account && account.sparks && Math.random() < 0.1) return Lines.say('sparks', userName(), { sparks: account.sparks });
    if (Math.random() < 0.08) return Lines.say('hungry', userName());
    return null;
  }
  function thought() {
    if (focusing() || V.on || S.away || knocking) return; // quiet while you focus, host or she's out
    if ((S.spot === 'bed' || (S.spot === 'sofa' && idleSec > 900)) && performance.now() > S.wakeUntil) return; // asleep
    if (Math.random() < 0.22 && modeNow() !== 'fun') { const f = Lines.fresh && Lines.fresh(); if (f) return say(f, 0, { live: true }); }
    const m = momentLine();
    if (m) return say(m);
    if (dropIn()) return;
    if (petBuddy() && Math.random() < 0.08) {
      const pn = buddyName(petBuddy());
      return say([`${pn}, stop chasing my cursor!`, `${pn} is judging your tabs`, `${pn} wants a snack too`, `Who’s a good ${petBuddy().kind}? ${pn} is!`][Math.floor(Math.random() * 4)]);
    }
    const r = Math.random();
    const chill = modeNow() === 'fun' || modeNow() === 'life';
    if (chill && r >= 0.4) return say(Lines.say(r < 0.7 ? 'hello' : modeNow() === 'fun' ? 'modeFun' : 'modeLife', userName()));
    if (r < 0.15 || (chill && r < 0.4)) {
      const [q, a] = Lines.joke();
      say(q, 2600); setTimeout(() => say(a + (Math.random() < 0.3 ? ' Ba dum tss.' : ''), 3200), 3200);
    } else if (r < 0.8) say(Lines.dialect(settings.dialects, userName()));
    else say(Lines.say('idle', userName()));
  }

  /* ---------- snacks ---------- */
  function onFeed(f) {
    const key = typeof f === 'string' ? f : f && f.key, who = (f && f.who) || 'me';
    const snack = Food.SNACKS[key];
    if (who === 'pet' || (snack && snack.pet && who === 'me')) return feedPet(key);
    if (who === 'guest') return feedGuest(key);
    if (who === 'all') {
      feed(key); setTimeout(() => feedPet(), 400); setTimeout(() => feedGuest(key), 800);
      setTimeout(() => say(Lines.say('feedAll', userName())), 4200);
      return;
    }
    feed(key);
  }
  function feedPet(key) {
    const b = petBuddy();
    if (!b) return say('I don’t have a pet yet! Pick one in Buddies.', 2600);
    const foods = Food.petFoods(b.kind);
    const k = foods.includes(key) ? key : foods[Math.floor(Math.random() * foods.length)];
    P.food = { key: k, start: performance.now() }; P.lastKey = ''; wake();
    setTimeout(() => { P.food = null; P.lastKey = ''; }, 3800);
    if (S.state !== 'eat') setTimeout(() => say(Lines.say('petFed', userName(), { pet: buddyName(b) }), 2400), 900);
  }
  function feedGuest(key) {
    if (!V.on || V.state !== 'stay') { if (V.on) return; return say('No guests right now. Call a buddy over first!', 2600); }
    const k = V.animal ? (Food.petFoods(V.animal)[0] || key) : (Food.SNACKS[key] && !Food.SNACKS[key].pet ? key : 'cake');
    V.food = { key: k, start: performance.now() }; V.lastKey = ''; wake();
    later(() => { V.food = null; V.lastKey = ''; }, 3800);
    vsay(V.animal ? SOUNDS[V.animal] : (Food.SNACKS[k].say[0] || 'Yum!'), 2400);
    later(() => say(Lines.say('guestFed', userName()), 2200), 2600);
  }
  function feed(key) {
    if (!Food.SNACKS[key] || Food.SNACKS[key].pet) return;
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
      S.halfDone = false; S.askedStill = false;
      focusTimer = setTimeout(() => { S.focusUntil = 0; S.state = 'wave'; S.stateUntil = performance.now() + 2400; setMood('proud', 60000); say(Lines.say('focusEnd', userName(), { min: S.focusMin })); }, S.focusUntil - Date.now());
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
        say(a.note || Lines.say('visitBack', userName(), { to: a.to }));
      }
    }
  }

  /* ---------- knock knock: a real friend's visit waits for your yes ---------- */
  function knock(v) {
    if (knocking || V.on) return;
    if (!v.knockMs) return startVisit(v); // older server: no knock
    knocking = v;
    if (S.spot === 'bed' || S.spot === 'sofa') S.wakeUntil = performance.now() + 120000;
    S.state = S.state === 'spot' ? 'spot' : 'wave'; S.stateUntil = performance.now() + 1600;
    Voice.pop(); setTimeout(() => Voice.pop(), 200); setTimeout(() => Voice.pop(), 900); setTimeout(() => Voice.pop(), 1100);
    say(Lines.say('knock', userName(), { friend: v.name || 'A friend' }) + (v.message ? `\n“${v.message}”` : ''), 0, { live: true, knock: true });
    knockBox.hidden = false;
    v.timer = setTimeout(() => { if (knocking === v) { endKnock(); say(Lines.say('knockGone', userName())); } }, Math.max(10000, v.knockMs - 8000));
  }
  function endKnock() { if (knocking) clearTimeout(knocking.timer); knocking = null; knockBox.hidden = true; clearTimeout(typing); bubble.hidden = true; }
  knockBox.addEventListener('click', async (e) => {
    e.stopPropagation();
    const b = e.target.closest('button'); if (!b || !knocking) return;
    const v = knocking, accept = b.dataset.k === 'yes';
    endKnock();
    try {
      const r = bridge ? await bridge.invoke('visit:respond', { id: v.id, accept }) : { ok: true, status: accept ? 'accepted' : 'declined' };
      if (accept && r && r.status === 'accepted') { S.wakeUntil = performance.now() + Math.max(60000, v.stayMs || 120000); startVisit(v); }
      else if (accept) say('Oh, they already left. Next time!');
      else say(Lines.say('knockNo', userName()));
    } catch (err) { say(err && err.message ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : 'Couldn’t answer the door.'); }
  });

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
    const b = v.buddy, fill = (s) => Lines.g(s).replace(/\{name\}/g, userName() || Lines.g('{u:habibti|habibi}'));
    const scripts = (Buddies.SCRIPTS[b.role] || Buddies.SCRIPTS.friend);
    const script = scripts[Math.floor(Math.random() * scripts.length)];
    if (b.kind === 'person' && b.role !== 'delivery') line('v', `Hi! It’s ${v.name}!`);
    if (b.kind !== 'person') line('h', `${v.name}! Ahlan!`);
    script.forEach((text, i) => line(i % 2 ? 'h' : 'v', fill(text).replace(/\b(Lulu|Zaatar|Kaak|Bolt)\b/, v.name)));
    if (b.brings === 'food') later(() => feed(['ramen', 'shawarma', 'pizza', 'falafel', 'knafeh', 'manakish', 'fries'][Math.floor(Math.random() * 7)]), now() + 3600);
    if (v.treat) { later(() => say(`I got you a treat, ${v.name}!`, 2400), now()); later(() => feedGuest(b.kind === 'person' ? ['cake', 'knafeh', 'icecream', 'bubbletea', 'cookies'][Math.floor(Math.random() * 5)] : null), now() + 2600); }
    later(leave, now() + (b.brings === 'food' ? 2000 : 1500) + (v.treat ? 6500 : 0));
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
    const vb = V.food ? Math.min(3, Math.floor((now - V.food.start) / 900)) : 0;
    const pose = V.food && !V.animal ? { name: 'eat', talk: Math.floor(now / 220) % 2 === 0 } : V.state === 'stay' ? { name: 'stand', talk, smile: !talk, blink: now < S.blinkUntil } : { name: 'walk', frame: V.frame };
    const key = [V.animal, V.outfit, pose.name, pose.frame, talk, pose.talk, pose.blink, V.food && V.food.key, vb].join('|');
    if (key !== V.lastKey) {
      if (V.animal) A.drawAnimal(vctx, V.animal, { frame: V.state === 'stay' ? 0 : V.frame, blink: pose.blink }, 0); else A.renderPerson(vctx, V.look, V.outfit, pose, 0);
      if (V.food) { if (V.animal) Food.draw(vctx, V.food.key, 34, 42, 1, vb); else Food.draw(vctx, V.food.key, A.OX + 10, A.OY + 16, 1, vb); }
      V.lastKey = key;
    }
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
  const mine = (b) => (settings.myBuddies || []).includes(b.id); // only buddies you added
  const petBuddy = () => (settings.pet ? Buddies.BUDDIES.find((b) => b.id === settings.pet && b.kind !== 'person' && mine(b)) : null);
  function callBuddy(id) {
    let treat = false;
    if (id && typeof id === 'object') { treat = !!id.treat; id = id.id; }
    const b = Buddies.BUDDIES.find((x) => x.id === id && mine(x));
    if (!b || V.on || S.away || focusing()) { if (focusing()) say('After your focus session!', 2200); else if (V.on) say('One guest at a time!', 2200); return; }
    startVisit({ buddy: b, name: buddyName(b), look: b.look, outfit: b.outfit, stayMs: 60000, treat });
  }
  function dropIn() {
    if (settings.buddiesDropIn === false || V.on || S.away) return false;
    let last = 0; try { last = Number(localStorage.getItem('rafiq-dropin')) || 0; } catch {}
    if (Date.now() - last < 45 * 60000 || Math.random() > 0.12) return false;
    const pool = Buddies.BUDDIES.filter((b) => b.id !== settings.pet && mine(b));
    if (!pool.length) return false;
    try { localStorage.setItem('rafiq-dropin', String(Date.now())); } catch {}
    callBuddy(pool[Math.floor(Math.random() * pool.length)].id);
    return true;
  }
  function tickPet(now, k) {
    const b = petBuddy();
    const gone = !b || settings.visible === false || (S.away && S.away.phase === 'gone');
    if (gone) { if (!pcanvas.hidden) pcanvas.hidden = true; P.x = -999; return; }
    pcanvas.hidden = false;
    const target = S.x + (S.dir > 0 ? -CW * 0.5 : CW * 0.5);
    if (P.x === -999) P.x = target;
    const d = P.food ? 0 : target - P.x;
    if (Math.abs(d) > 8) { P.dir = d > 0 ? 1 : -1; P.x += P.dir * Math.min(Math.abs(d), 1.5 * k); P.frameT += k; if (P.frameT > 7) { P.frame ^= 1; P.frameT = 0; } P.moving = true; }
    else { P.moving = false; P.dir = S.x > P.x ? 1 : -1; }
  }
  function drawPet(now) {
    const b = petBuddy(); if (!b || pcanvas.hidden) return;
    const blink = now < S.blinkUntil;
    const pb = P.food ? Math.min(3, Math.floor((now - P.food.start) / 900)) : 0;
    const key = [b.kind, P.moving ? P.frame : 's', blink, P.food && P.food.key, pb].join('|');
    if (key !== P.lastKey) { A.drawAnimal(pctx, b.kind, { frame: P.moving ? P.frame : 0, blink }, 0); if (P.food) Food.draw(pctx, P.food.key, 34, 42, 1, pb); P.lastKey = key; }
    pcanvas.style.transform = `translate3d(${Math.round(P.x)}px, ${Math.round(floorY())}px, 0) scaleX(${P.dir < 0 ? -1 : 1})`;
  }

  /* ---------- weather and battery ---------- */
  const SCENE_LINE = { rain: 'rain', snow: 'cold', beach: 'hot', night: 'starry', cloudy: 'cloudy', fog: 'foggy', wind: 'windy' };
  function previewScene(k) {
    Scene.setPreview(k); S.lastKey = ''; wake();
    const line = SCENE_LINE[k];
    if (line) setTimeout(() => say(Lines.say(line, userName(), { city: (settings.city && settings.city.name) || 'here', temp: (Scene.weather || {}).temp })), 600);
  }
  function onWeather(w) {
    const changed = !weather || weather.kind !== w.kind;
    weather = w; S.lastKey = ''; Scene.setWeather(w);
    if (changed && !focusing()) setTimeout(() => say(Lines.say(w.kind === 'snow' ? 'cold' : w.kind, userName(), { city: w.city, temp: w.temp })), 6000);
  }
  if (navigator.getBattery) navigator.getBattery().then((b) => {
    let warned = 1;
    const check = () => {
      charging = b.charging; batteryPct = Math.round(b.level * 100);
      if (b.charging) { if (warned < 1) { setMood('happy', 5000); say(Lines.say('charging')); } warned = 1; return; }
      const pct = batteryPct;
      if ((pct <= 10 && warned > 0.1) || (pct <= 20 && warned > 0.2)) {
        warned = pct <= 10 ? 0.1 : 0.2;
        setMood('worried', 20000);
        // walk to the bottom-right corner, next to the battery icon, then tell you
        if (settings.movement !== 'stay' && !S.away && !V.on && !['drag', 'fall', 'jump', 'eat'].includes(S.state) && S.spot === 'none') {
          S.perch = null; S.state = 'walk'; S.target = geo.right - CW - 4; S.dir = S.target > S.x ? 1 : -1;
          setTimeout(() => say(Lines.say('batteryLow', userName(), { pct })), Math.min(9000, Math.abs(S.target - S.x) * 16 + 400));
        } else say(Lines.say('batteryLow', userName(), { pct }));
      }
    };
    b.addEventListener('levelchange', check); b.addEventListener('chargingchange', check); check();
  }).catch(() => {});

  /* ---------- furniture: where she is depends on what's going on (or what you picked) ---------- */
  function breakfastNow(d) {
    if (!(settings.weekend || []).includes(d.getDay()) || d.getHours() < 7 || d.getHours() >= 11) return false;
    const k = 'rafiq-breakfast', today = d.toDateString();
    let st = null; try { st = JSON.parse(localStorage.getItem(k) || 'null'); } catch {}
    if (!st || st.day !== today) { st = { day: today, at: Date.now() }; try { localStorage.setItem(k, JSON.stringify(st)); } catch {} }
    return Date.now() - st.at < 30 * 60000; // half an hour of breakfast in bed, then up!
  }
  function wantSpot(now) {
    if (S.away || V.on || S.perch || S.chute || ['drag', 'fall', 'jump', 'eat', 'sunbathe'].includes(S.state)) return 'none';
    const m = settings.spot || 'auto';
    if (m !== 'auto') return m === 'none' ? 'none' : m;
    if (focusing()) return 'desk';
    const d = new Date(), h = d.getHours();
    const awake = now < S.wakeUntil;
    if ((h >= 23 || h < 6) && !awake) return 'bed';
    if (breakfastNow(d)) return 'breakfast';
    if (idleSec >= 300 && !awake) return 'sofa';
    return 'none';
  }
  const SPOT_LINE = { bed: 'bed', sofa: 'sofa', breakfast: 'breakfast' };
  function updateSpot(now) {
    const want = wantSpot(now);
    if (want === S.spot) return;
    const was = S.spot;
    S.spot = want; S.lastKey = ''; furnKey = '';
    if (want !== 'none') {
      S.state = 'spot'; S.dir = 1;
      S.x = Math.max(geo.left + 48, Math.min(geo.right - CW - 48, S.x)); // room for the furniture
      if (SPOT_LINE[want] && !knocking && !V.on) setTimeout(() => say(Lines.say(SPOT_LINE[want], userName())), 500);
    } else if (was !== 'none' && S.state === 'spot') { S.state = 'idle'; S.stateUntil = now + 2000; }
  }
  function drawFurniture(now) {
    const on = S.spot !== 'none' && settings.visible !== false;
    if (!on) { if (!fB.hidden) { fB.hidden = fF.hidden = true; furnKey = ''; } return; }
    const t = Math.floor(now / 700);
    const k = [S.spot, t % 6, S.spot === 'sofa' && idleSec > 900 && now > S.wakeUntil, now < S.wakeUntil].join('|');
    if (k !== furnKey) { F.draw(fbx, ffx, S.spot, t, { zzz: (S.spot === 'bed' || (S.spot === 'sofa' && idleSec > 900)) && now > S.wakeUntil }); furnKey = k; }
    fB.hidden = fF.hidden = false;
    const fx = Math.round(S.x + CW / 2 - F.FW), fy = Math.round(geo.floor - F.FH * 2 + (S.spot === 'bed' || S.spot === 'breakfast' ? 0 : 0));
    fB.style.transform = fF.style.transform = `translate3d(${fx}px, ${fy}px, 0)`;
  }

  /* ---------- the window you're using: she can sit on it, and talks about the kind of app ---------- */
  function startFall() {
    S.state = 'fall'; S.vy = 0;
    S.chute = groundY() - S.y > 140; // high up: parachute!
    if (S.chute) say(Lines.say('parachute', userName()), 2000);
    wake();
  }
  const lastComment = {}; let lastAnyComment = 0, appTimer = null, lastCat = null;
  function onApp(a) {
    const prev = appInfo; appInfo = a;
    if (S.perch) {
      const r = a.rect, pr = S.perch.rect;
      const same = r && !a.minimized && !a.maximized && !a.fullscreen && Math.abs(r.w - pr.w) < 4 && Math.abs(r.h - pr.h) < 4;
      if (same) { S.x += r.x - pr.x; S.perch.rect = r; if (S.state !== 'jump' && S.state !== 'fall') S.y = groundY(); } // ride along when you move it
      else { S.perch = null; S.state = 'idle'; startFall(); setTimeout(() => say(Lines.say('fellOff', userName()), 2000), S.chute ? 1800 : 300); }
    }
    if (!a.comments || a.cat === lastCat) return;
    lastCat = a.cat; clearTimeout(appTimer);
    appTimer = setTimeout(() => appComment(a.cat), 15000); // only if you stay there a bit
  }
  function appComment(cat) {
    if (!appInfo || appInfo.cat !== cat || V.on || S.away || knocking || settings.visible === false) return;
    if (S.spot === 'bed' && performance.now() > S.wakeUntil) return;
    const now = Date.now();
    if (focusing()) {
      if (['video', 'social', 'game', 'shopping'].includes(cat) && now - (lastComment.nudge || 0) > 5 * 60000) { lastComment.nudge = now; say(Lines.say('app_focus_nudge', userName())); }
      return;
    }
    if (!Lines.has('app_' + cat) || now - (lastComment[cat] || 0) < 25 * 60000 || now - lastAnyComment < 4 * 60000) return;
    if (Math.random() > ({ quiet: 0.25, normal: 0.55, chatty: 0.85 }[settings.chatty] || 0.55)) return;
    lastComment[cat] = lastAnyComment = now;
    say(Lines.say('app_' + cat, userName()));
  }

  /* ---------- one scheduler with an adaptive frame rate ---------- */
  let last = performance.now(), timer = null, raf = null;
  function fpsFor() {
    const busy = V.on || (S.away && S.away.phase !== 'gone') || S.state === 'drag' || S.state === 'fall' || S.state === 'jump' || S.state === 'eat' || performance.now() < S.talkUntil || S.state === 'wave' || P.food;
    if (!busy && S.state === 'spot') return (onBattery ? 1.5 : 1) * 1000 / 4;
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
    if (settings.visible === false) { canvas.hidden = true; bubble.hidden = true; sign.hidden = true; $('fx').hidden = true; pcanvas.hidden = true; fB.hidden = fF.hidden = chuteC.hidden = true; furnKey = ''; Voice.stop(); timer = setTimeout(() => requestAnimationFrame(tick), 1000); return; }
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
          if (S.toPerch) { // under the window: jump up onto it
            S.toPerch = false;
            if (canPerch() && S.x + CW / 2 > appInfo.rect.x && S.x + CW / 2 < appInfo.rect.x + appInfo.rect.w) {
              S.perch = { rect: appInfo.rect };
              const h = S.y - groundY() + 24;
              S.state = 'jump'; S.vy = -Math.sqrt(2 * 0.55 * h); S.perchSaid = false;
              break;
            }
          }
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
      case 'spot': break; // sitting at the desk, on the sofa or in bed
      case 'jump': case 'fall': {
        S.vy += 0.55 * k;
        if (S.chute) { S.vy = Math.min(S.vy, 1.3); S.x += Math.sin(now / 500) * 0.6 * k; } // floating down
        S.y += S.vy * k;
        const g = groundY();
        if (S.vy > 0 && S.y >= g) {
          S.y = g; S.vy = 0;
          const wasChute = S.chute; S.chute = false;
          if (S.perch && S.state === 'jump' && !S.perchSaid) { S.perchSaid = true; if (Math.random() < 0.5) say(Lines.say('perch', userName())); }
          else if (S.state === 'fall' && !wasChute) say(Lines.say('landed'));
          if (S.state === 'fall' && settings.movement === 'stay' && !S.perch && bridge && S.dropped) { S.dropped = false; bridge.send('settings:set', { stayX: Math.round(S.x) }); }
          S.state = 'idle'; S.stateUntil = now + 2500;
        }
        break;
      }
      case 'drag': break;
    }
    updateSpot(now);
    if (S.state !== 'drag' && S.state !== 'jump' && S.state !== 'fall') S.y = groundY() + (S.state === 'spot' ? sinkY() : 0);
    if (!S.away) {
      if (S.perch && S.state !== 'jump' && S.state !== 'fall') S.x = Math.max(S.perch.rect.x - 10, Math.min(S.perch.rect.x + S.perch.rect.w - CW + 10, S.x));
      S.x = Math.max(geo.left, Math.min(geo.right - CW, S.x));
    }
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
    S.hover = hitRafiq(x, y) || hitBubble(x, y);
  }
  /* the main process decides click-through from these boxes on every cursor check (even when the
     mouse is still and she walks under it), so a click on her never falls through to the window behind */
  let lastBoxes = '', boxesAt = 0;
  function sendHitboxes(now) {
    if (!bridge || now - boxesAt < 30) return;
    const boxes = [];
    if (!S.away && !canvas.hidden && settings.visible !== false) boxes.push([Math.round(S.x + 14 + (S.spot === 'bed' && S.state === 'spot' ? 14 : 0)), Math.round(S.y + 10), CW - 28, CH - 10]);
    if (!bubble.hidden) { const r = bubble.getBoundingClientRect(); boxes.push([Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]); }
    const k = JSON.stringify(boxes);
    if (k === lastBoxes) return;
    lastBoxes = k; boxesAt = now;
    bridge.send('hitbox', boxes);
  }
  let downAt = null, lastClick = 0, pokes = [];
  /* poking her: the more you poke, the bigger the reaction (it calms down after 10 seconds) */
  function poke(n, now) {
    if (n <= 2) { S.state = 'jump'; S.vy = -7; say(Lines.say('hello', userName())); }
    else if (n <= 4) { S.state = 'jump'; S.vy = -5; setMood('annoyed', 4000); say(Lines.say('poke1', userName())); }
    else if (n <= 7) { S.state = 'jump'; S.vy = -9; setMood('annoyed', 8000); say(Lines.say('poke2', userName())); }
    else if (n <= 10) { setMood('annoyed', 12000); S.state = 'wave'; S.stateUntil = now + 1600; say(Lines.say('poke3', userName())); }
    else { // enough: she turns around and walks off to the other side
      pokes = []; setMood('annoyed', 20000); say(Lines.say('poke4', userName()));
      if (settings.movement !== 'stay' && !S.perch && S.state !== 'spot') { const mid = (geo.left + geo.right) / 2; S.state = 'walk'; S.target = S.x < mid ? geo.right - CW - 20 : geo.left + 20; S.dir = S.target > S.x ? 1 : -1; }
    }
    wake();
  }
  const release = () => { bridge && bridge.send('drag', false); };
  canvas.addEventListener('pointerdown', (e) => {
    downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    bridge && bridge.send('drag', true); // stay grabbable until you let go
  });
  canvas.addEventListener('pointercancel', () => { downAt = null; release(); });
  window.addEventListener('blur', release);
  bubble.addEventListener('click', (e) => { if (e.target === closeBtn) return; bridge && bridge.send('panel:open', 'talk'); }); // click the bubble to answer her
  closeBtn.addEventListener('click', (e) => { e.stopPropagation(); closeAnswer(); });
  window.addEventListener('pointermove', (e) => {
    if (!bridge) onCursor(e.clientX, e.clientY);
    if (downAt && S.state !== 'drag' && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6) {
      S.state = 'drag'; S.chute = false; S.perch = null; S.dragOff = { x: downAt.x - S.x, y: downAt.y - S.y };
      say(Lines.say('drag'));
    }
    if (S.state === 'drag') onCursor(e.clientX, e.clientY);
  });
  window.addEventListener('mouseup', () => {
    release();
    if (S.state === 'drag') {
      downAt = null; S.perch = null; S.dropped = true;
      const r = appInfo && appInfo.rect;
      if (canPerch() && S.x + CW / 2 > r.x && S.x + CW / 2 < r.x + r.w && S.y + CH < r.y + 10) S.perch = { rect: r }; // dropped above your window: land on it
      startFall(); return;
    }
    if (downAt) {
      const now = performance.now();
      if (S.state === 'spot' && (S.spot === 'bed' || S.spot === 'sofa') && now > S.wakeUntil) { S.wakeUntil = now + 90000; S.lastKey = ''; say(Lines.say('wakeUp', userName())); downAt = null; return; }
      pokes = pokes.filter((t) => now - t < 10000); pokes.push(now);
      const n = pokes.length;
      if (n <= 2 && now - lastClick < 400) { bridge && bridge.send('panel:open', 'talk'); lastClick = 0; pokes = []; } // double-click: talk to her
      else { lastClick = now; poke(n, now); }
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
        const moveChanged = s.movement && s.movement !== settings.movement;
        settings = { ...settings, ...s }; look = A.makeLook(settings.look); S.lastKey = ''; Scene.setEnabled(settings.scenes); applyGender();
        if (moveChanged) { if (settings.movement === 'stay') { S.perch = null; if (settings.stayX == null && bridge) bridge.send('settings:set', { stayX: Math.round(S.x) }); } say(Lines.say(settings.movement, userName()), 2200); S.state = 'idle'; S.stateUntil = 0; }
        if (outfitChanged && settings.visible !== false) { S.state = 'wave'; S.stateUntil = performance.now() + 1600; say(settings.outfit === 'auto' ? 'I’ll dress for the weather!' : 'New fit. How do I look?', 2200); }
        wake();
      });
      bridge.on('feed', onFeed);
      bridge.on('say', (t) => { S.state = 'idle'; S.stateUntil = performance.now() + 6000; say(t, 0, { live: true, answer: true }); }); // replies to you: stay until closed
      bridge.on('focus', setFocus);
      bridge.on('weather', onWeather);
      bridge.on('account', (a) => { account = a; });
      bridge.on('visitor', knock);
      bridge.on('buddy', callBuddy);
      bridge.on('scene-preview', previewScene);
      bridge.on('away', goVisit);
      bridge.on('visit-back', (b) => {
        if (!b || b.status === 'done') return;
        const line = Lines.say(b.status === 'declined' ? 'visitDeclined' : 'visitExpired', userName(), { to: b.to || 'your friend' });
        if (S.away) { S.away.until = 0; S.away.note = line; } else say(line);
      });
      bridge.on('app', onApp);
      bridge.on('idle', (sec) => {
        idleSec = Number(sec) || 0;
        // in a focus session but no keyboard or mouse for 5 minutes: gently check in, once
        if (focusing() && idleSec >= 300 && !S.askedStill && settings.visible !== false) { S.askedStill = true; S.stillAsked = true; setMood('worried', 15000); say(Lines.say('stillHere', userName()), 0, { live: true }); }
        else if (S.stillAsked && idleSec < 60) { S.stillAsked = false; setMood('happy', 6000); if (focusing()) say(Lines.say('stillBack', userName()), 2600); }
      });
      bridge.on('fresh', (f) => Lines.addFresh && Lines.addFresh(f));
      bridge.on('say-live', (t) => { S.wakeUntil = performance.now() + 60000; say(t, 0, { live: true, answer: true }); });
      bridge.on('moment', (m) => {
        if (!m || !Lines.LINES[m.key]) return;
        if (m.key === 'looking') S.wakeUntil = performance.now() + 60000;
        if (m.key === 'habitStudy' && (modeNow() === 'fun' || modeNow() === 'life')) return; // not now: you're relaxing
        if (/^miss/.test(m.key)) { // she missed you: a little sad, then happy you're back
          S.wakeUntil = performance.now() + 120000;
          if (m.key === 'missDays' || m.key === 'missWeek') { setMood('sad', 3500); setTimeout(() => { setMood('excited', 15000); S.state = 'wave'; S.stateUntil = performance.now() + 2000; }, 3500); }
          else { setMood('excited', 12000); S.state = 'wave'; S.stateUntil = performance.now() + 2000; }
        }
        if (m.key === 'hyperfocus') setMood('worried', 10000);
        say(Lines.say(m.key, userName(), m.vars), 0, m.key === 'hyperfocus' || /^miss/.test(m.key) ? { live: true } : undefined);
      });
    } else {
      const fit = () => applyGeometry({ width: innerWidth, height: innerHeight, floor: innerHeight - 48, left: 0, right: innerWidth });
      addEventListener('resize', fit); fit();
    }
    look = A.makeLook(settings.look); Scene.setEnabled(settings.scenes); Scene.setLowPower(onBattery); applyGender();
    S.x = (geo.right - geo.left) * 0.6; S.y = floorY();
    const now = performance.now();
    S.nextThought = now + 6000; S.stateUntil = now + 1500;
    setTimeout(() => say(Lines.say('hello', userName())), 800);
    schedule();
  }
  window.__rafiq = { S, V, P, callBuddy, modeNow, moodNow, poke, setMood, thought, momentLine, Scene, previewScene, say, feed, onFeed, setFocus, onWeather, startVisit, goVisit, knock, onApp, setIdle: (n) => { idleSec = n; }, setSettings: (p) => { settings = { ...settings, ...p }; applyGender(); }, setLook: (l) => { look = A.makeLook(l); S.lastKey = ''; } }; // for testing
  boot();
})();
