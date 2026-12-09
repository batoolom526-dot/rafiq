/* art.js: every character is drawn in code, rectangle by rectangle.
   People: 32x44 bodies on a 48x54 canvas (room above for umbrella and jumps), shown at 2x.
   Looks are fully customisable per user: gender, skin, hijab, hair, eyes, glasses, beard.
   API: drawPerson(ctx, look, outfit, pose, t), renderPerson(ctx, look, outfit, pose, t, opts),
        drawAnimal(ctx, kind, pose, t), makeLook(partial), lookFromPhoto(img). */
(function () {
  const W = 48, H = 54, OX = 8, OY = 9;

  /* ---------- colour helpers ---------- */
  const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const rgb2hex = (r) => '#' + r.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const shade = (h, k) => rgb2hex(hex2rgb(h).map((v) => v * k));
  const mix = (a, b, k) => { const A = hex2rgb(a), B = hex2rgb(b); return rgb2hex(A.map((v, i) => v + (B[i] - v) * k)); };

  /* ---------- look options ---------- */
  const SKINS = { porcelain: '#f6d9c6', light: '#efc6a4', tan: '#d9a27b', olive: '#c08a5e', brown: '#8d5a3b', deep: '#5e3b27' };
  const HAIRS = { black: '#1f1a18', darkBrown: '#3b2a20', brown: '#6b4a32', auburn: '#8a3f22', blonde: '#d9b56a', grey: '#a9a6a2' };
  const EYES = { brown: '#3a2419', darkBrown: '#24150f', hazel: '#6b5a2a', green: '#3f6b45', blue: '#3e6aa3', grey: '#6d7680' };

  const DEFAULT_LOOK = { gender: 'female', skin: 'light', hijab: true, hijabColor: '#f3f0e8', hair: 'black', hairStyle: 'long', eyes: 'brown', glasses: false, beard: false };
  function makeLook(partial) {
    const L = Object.assign({}, DEFAULT_LOOK, partial || {});
    const skin = SKINS[L.skin] || L.skin;
    const hair = HAIRS[L.hair] || L.hair;
    return Object.assign(L, {
      skinC: skin, skinShade: shade(skin, 0.86), blush: mix(skin, '#e07a78', 0.35),
      hairC: hair, hairShade: shade(hair, 0.75),
      eyeC: EYES[L.eyes] || L.eyes, brow: shade(hair === HAIRS.blonde ? '#6b4a32' : hair, 0.9),
      lip: L.gender === 'male' ? shade(skin, 0.7) : mix(shade(skin, 0.7), '#b8545a', 0.6), mouth: '#5b2328',
      hijabC: L.hijabColor, hijabShade: shade(L.hijabColor, 0.86), hijabFold: shade(L.hijabColor, 0.76),
    });
  }

  /* ---------- outfits (shared by every look; some swap by gender) ---------- */
  const OUTFITS = {
    usual:   { name: 'Cardigan', top: '#ecdf9f', inner: '#f8f6ef', bottom: '#b8a487', shoe: '#6b4a35', detail: 'knit' },
    hoodie:  { name: 'Hoodie', top: '#7f8fb8', bottom: '#3f4456', shoe: '#e9e6df', detail: 'hoodie' },
    blazer:  { name: 'Blazer', top: '#2f3a4f', inner: '#f8f6ef', bottom: '#2f3a4f', shoe: '#1c1c1c', detail: 'blazer' },
    gym:     { name: 'Gym', top: '#4aa58b', bottom: '#2b2f36', shoe: '#f2f2f2', detail: 'gym', hijab: '#2b2f36' },
    pajamas: { name: 'Pajamas', top: '#a9c8ec', bottom: '#a9c8ec', shoe: '#a9c8ec', detail: 'dots', nightcap: true },
    friday:  { name: 'Friday', top: '#2a2522', bottom: '#2a2522', shoe: '#8c6b46', detail: 'abaya', hijab: '#2a2522',
               male: { name: 'Thobe', top: '#f4f2ec', bottom: '#f4f2ec', shoe: '#8c6b46', detail: 'thobe' } },
    jersey:  { name: 'Match jersey', top: '#c8323a', bottom: '#f3f1ec', shoe: '#1c1c1c', detail: 'jersey' },
    winter:  { name: 'Winter coat', top: '#7a5136', bottom: '#3d3a36', shoe: '#3b2a1f', detail: 'coat', beanie: true },
    rain:    { name: 'Raincoat', top: '#f1c93a', bottom: '#f1c93a', shoe: '#3e8a4a', detail: 'rain', hood: '#f1c93a', hijab: '#f1c93a' },
    beach:   { name: 'Beach', top: '#2f8fa8', bottom: '#2f8fa8', shoe: '#e7b35a', detail: 'beach', hijab: '#2f8fa8', shades: true,
               male: { name: 'Beach', top: '#f3efe2', bottom: '#f08a3a', shoe: '#e7b35a', detail: 'flowers', shades: true } },
  };
  const outfitFor = (key, look) => {
    const o = OUTFITS[key] || OUTFITS.usual;
    const base = look.gender === 'male' && o.male ? o.male : o;
    return Object.assign({ topShade: shade(base.top, 0.84), bottomShade: shade(base.bottom, 0.84) }, base, { hijab: o.hijab, hood: o.hood, beanie: o.beanie, nightcap: o.nightcap });
  };

  function px(ctx, x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(OX + x, OY + y, w, h); }

  /* ---------- head ---------- */
  function drawHijab(ctx, c, s, f, by) {
    // rounded crown
    px(ctx, 11, -2 + by, 10, 1, c); px(ctx, 9, -1 + by, 14, 1, c); px(ctx, 8, 0 + by, 16, 3, c);
    px(ctx, 7, 3 + by, 18, 11, c);
    // wraps under the chin and falls over shoulders and chest as a soft triangle
    px(ctx, 8, 14 + by, 16, 2, c);
    px(ctx, 6, 15 + by, 20, 3, c); px(ctx, 7, 18 + by, 18, 2, c); px(ctx, 9, 20 + by, 14, 1, c); px(ctx, 11, 21 + by, 10, 1, c); px(ctx, 13, 22 + by, 6, 1, c);
    // shading + folds
    px(ctx, 7, 3 + by, 2, 11, s); px(ctx, 8, 0 + by, 1, 3, s); px(ctx, 6, 15 + by, 2, 3, s);
    // two soft fold lines where the fabric falls from the chin
    px(ctx, 11, 16 + by, 1, 2, s); px(ctx, 12, 18 + by, 1, 2, s);
    px(ctx, 20, 16 + by, 1, 2, s); px(ctx, 19, 18 + by, 1, 1, s);
    px(ctx, 9, 14 + by, 14, 1, s);
    px(ctx, 23, 4 + by, 1, 9, s);
  }
  function drawHair(ctx, L, by, behind) {
    const c = L.hairC, s = L.hairShade;
    if (behind) { // long hair falls behind the shoulders
      if (L.hairStyle === 'long') { px(ctx, 8, 4 + by, 16, 14, c); px(ctx, 8, 4 + by, 2, 14, s); }
      if (L.hairStyle === 'curly') { px(ctx, 7, 3 + by, 18, 11, c); for (let y = 4; y < 14; y += 2) { px(ctx, 6, y + by, 1, 1, c); px(ctx, 25, y + by, 1, 1, c); } }
      return;
    }
    // top of the head
    px(ctx, 10, -1 + by, 12, 1, c); px(ctx, 9, 0 + by, 14, 4, c);
    px(ctx, 9, 4 + by, 2, 3, c); px(ctx, 21, 4 + by, 2, 3, c);
    px(ctx, 12, 3 + by, 3, 1, s); // parting / fringe shading
    if (L.hairStyle === 'bun') { px(ctx, 13, -4 + by, 6, 3, c); px(ctx, 13, -4 + by, 2, 3, s); }
    if (L.hairStyle === 'curly') for (let x = 9; x < 23; x += 2) px(ctx, x, -2 + by, 1, 1, c);
    if (L.hairStyle === 'short' && L.gender === 'male') { px(ctx, 9, 4 + by, 1, 3, s); px(ctx, 22, 4 + by, 1, 3, s); } // fade
  }
  function drawFace(ctx, L, O, p, by, t) {
    const covered = L.hijab;
    const x0 = covered ? 11 : 10, x1 = covered ? 20 : 21;
    // face shape
    px(ctx, x0, 3 + by, x1 - x0 + 1, 10, L.skinC);
    px(ctx, x0 + 1, 13 + by, x1 - x0 - 1, 1, L.skinC);
    if (!covered) { px(ctx, 9, 6 + by, 1, 3, L.skinShade); px(ctx, 22, 6 + by, 1, 3, L.skinShade); } // ears
    px(ctx, x1, 5 + by, 1, 7, L.skinShade);
    if (covered) px(ctx, 11, 3 + by, 10, 1, L.hijabShade); // hijab rim on the forehead
    // brows (moods only change the face: brows, eyes, mouth)
    const mood = p.mood || '';
    if (mood === 'annoyed') { px(ctx, 12, 5 + by, 1, 1, L.brow); px(ctx, 13, 6 + by, 2, 1, L.brow); px(ctx, 19, 5 + by, 1, 1, L.brow); px(ctx, 17, 6 + by, 2, 1, L.brow); }
    else if (mood === 'worried' || mood === 'sad') { px(ctx, 12, 6 + by, 2, 1, L.brow); px(ctx, 14, 5 + by, 1, 1, L.brow); px(ctx, 17, 5 + by, 1, 1, L.brow); px(ctx, 18, 6 + by, 2, 1, L.brow); }
    else if (mood === 'excited' || mood === 'proud') { px(ctx, 12, 5 + by, 3, 1, L.brow); px(ctx, 17, 5 + by, 3, 1, L.brow); }
    else { px(ctx, 12, 6 + by, 3, 1, L.brow); px(ctx, 17, 6 + by, 3, 1, L.brow); }
    // eyes
    const pn = p.name;
    if (O.shades) {
      px(ctx, 11, 7 + by, 10, 3, '#1c1c1c'); px(ctx, 12, 7 + by, 2, 1, '#5a5a5a'); px(ctx, 17, 7 + by, 2, 1, '#5a5a5a');
    } else if (p.blink || pn === 'sleep') {
      px(ctx, 12, 8 + by, 3, 1, L.eyeC); px(ctx, 17, 8 + by, 3, 1, L.eyeC);
    } else if (mood === 'proud') { // happy closed eyes: ^ ^
      px(ctx, 13, 7 + by, 1, 1, L.eyeC); px(ctx, 12, 8 + by, 1, 1, L.eyeC); px(ctx, 14, 8 + by, 1, 1, L.eyeC);
      px(ctx, 18, 7 + by, 1, 1, L.eyeC); px(ctx, 17, 8 + by, 1, 1, L.eyeC); px(ctx, 19, 8 + by, 1, 1, L.eyeC);
    } else if (mood === 'sleepy') { // heavy lids
      px(ctx, 12, 8 + by, 3, 2, '#ffffff'); px(ctx, 13, 8 + by, 2, 2, L.eyeC); px(ctx, 12, 7 + by, 3, 2, L.skinShade);
      px(ctx, 17, 8 + by, 3, 2, '#ffffff'); px(ctx, 18, 8 + by, 2, 2, L.eyeC); px(ctx, 17, 7 + by, 3, 2, L.skinShade);
      px(ctx, 12, 9 + by, 3, 1, L.eyeC); px(ctx, 17, 9 + by, 3, 1, L.eyeC);
    } else if (mood === 'annoyed') { // narrowed
      px(ctx, 12, 8 + by, 3, 2, '#ffffff'); px(ctx, 13, 8 + by, 2, 2, L.eyeC); px(ctx, 13, 8 + by, 1, 1, '#120b08');
      px(ctx, 17, 8 + by, 3, 2, '#ffffff'); px(ctx, 18, 8 + by, 2, 2, L.eyeC); px(ctx, 18, 8 + by, 1, 1, '#120b08');
      px(ctx, 12, 7 + by, 3, 1, L.skinShade); px(ctx, 17, 7 + by, 3, 1, L.skinShade);
    } else {
      px(ctx, 12, 7 + by, 3, 3, '#ffffff'); px(ctx, 17, 7 + by, 3, 3, '#ffffff');
      px(ctx, 13, 7 + by, 2, 3, L.eyeC); px(ctx, 18, 7 + by, 2, 3, L.eyeC);
      px(ctx, 13, 8 + by, 1, 1, '#120b08'); px(ctx, 18, 8 + by, 1, 1, '#120b08');
      px(ctx, 14, 7 + by, 1, 1, '#ffffff'); px(ctx, 19, 7 + by, 1, 1, '#ffffff');
      if (mood !== 'excited' && mood !== 'worried') { px(ctx, 12, 7 + by, 3, 1, L.skinShade); px(ctx, 17, 7 + by, 3, 1, L.skinShade); } // relaxed lids (wide open when excited or worried)
      if (mood === 'sad') px(ctx, 12, 10 + by, 1, 1, '#7ec8f0'); // a small tear
    }
    if (L.glasses && !O.shades) {
      const g = '#c9ccd1';
      px(ctx, 11, 6 + by, 5, 1, g); px(ctx, 11, 10 + by, 5, 1, g); px(ctx, 11, 6 + by, 1, 5, g); px(ctx, 15, 6 + by, 1, 5, g);
      px(ctx, 16, 6 + by, 5, 1, g); px(ctx, 16, 10 + by, 5, 1, g); px(ctx, 16, 6 + by, 1, 5, g); px(ctx, 20, 6 + by, 1, 5, g);
    }
    // nose + cheeks
    px(ctx, 16, 9 + by, 1, 2, L.skinShade);
    if (L.gender !== 'male') { px(ctx, 11, 10 + by, 2, 1, L.blush); px(ctx, 19, 10 + by, 2, 1, L.blush); }
    // beard (full, no gaps), drawn before the mouth
    if (L.beard) { px(ctx, x0, 10 + by, x1 - x0 + 1, 3, L.hairC); px(ctx, x0 + 1, 13 + by, x1 - x0 - 1, 1, L.hairC); px(ctx, 14, 11 + by, 4, 1, L.hairShade); }
    // mouth
    if (p.talk) { px(ctx, 14, 12 + by, 4, 2, L.mouth); px(ctx, 15, 13 + by, 2, 1, '#c86a70'); }
    else if (mood === 'excited') { px(ctx, 13, 11 + by, 6, 1, L.mouth); px(ctx, 14, 12 + by, 4, 1, L.mouth); px(ctx, 14, 11 + by, 4, 1, '#ffffff'); }
    else if (mood === 'sad') { px(ctx, 14, 12 + by, 4, 1, L.lip); px(ctx, 13, 13 + by, 1, 1, L.lip); px(ctx, 18, 13 + by, 1, 1, L.lip); }
    else if (mood === 'worried') { px(ctx, 15, 12 + by, 2, 2, L.mouth); }
    else if (mood === 'annoyed') { px(ctx, 14, 12 + by, 4, 1, L.lip); px(ctx, 19, 11 + by, 1, 1, L.blush || '#e8a0a0'); px(ctx, 12, 11 + by, 1, 1, L.blush || '#e8a0a0'); }
    else if (mood === 'sleepy') { px(ctx, 15, 12 + by, 2, 1, L.lip); }
    else if (mood === 'calm') px(ctx, 14, 12 + by, 4, 1, L.lip);
    else if (p.smile || mood === 'proud' || mood === 'happy' || pn === 'wave' || pn === 'armsUp') { px(ctx, 14, 12 + by, 4, 1, L.lip); px(ctx, 13, 11 + by, 1, 1, L.lip); px(ctx, 18, 11 + by, 1, 1, L.lip); }
    else px(ctx, 14, 12 + by, 4, 1, L.lip);
  }

  /* ---------- whole person ---------- */
  function drawPerson(ctx, lookIn, outfitKey, pose, t) {
    const L = lookIn && lookIn.skinC ? lookIn : makeLook(lookIn);
    const O = outfitFor(outfitKey, L);
    const p = pose || { name: 'stand' };
    const pn = p.name;
    const walking = pn === 'walk';
    const by = walking && p.frame ? 1 : 0;
    const head = Object.assign({}, L);
    if (L.hijab && O.hijab) { head.hijabC = O.hijab; head.hijabShade = shade(O.hijab, 0.86); head.hijabFold = shade(O.hijab, 0.76); }
    const useHood = !!O.hood;

    if (!L.hijab && !useHood) drawHair(ctx, L, by, true);

    // legs
    const legY = 33;
    if (O.detail === 'abaya' || O.detail === 'thobe') {
      px(ctx, 9, legY, 14, 9, O.bottom); px(ctx, 9, legY, 2, 9, O.bottomShade);
    } else {
      const l = walking ? (p.frame ? -1 : 1) : 0;
      const legW = L.gender === 'male' ? 5 : 5;
      px(ctx, 10 + l, legY, legW, 9, O.bottom); px(ctx, 17 - l, legY, legW, 9, O.bottom);
      px(ctx, 10 + l, legY, 1, 9, O.bottomShade); px(ctx, 17 - l, legY, 1, 9, O.bottomShade);
      if (O.detail === 'jersey') { px(ctx, 10 + l, legY + 5, 5, 4, '#c8323a'); px(ctx, 17 - l, legY + 5, 5, 4, '#c8323a'); }
      if (O.detail === 'flowers') { px(ctx, 10 + l, legY + 5, 5, 4, L.skinC); px(ctx, 17 - l, legY + 5, 5, 4, L.skinC); }
    }
    const fl = walking ? (p.frame ? -1 : 1) : 0;
    px(ctx, 9 + fl, 42, 6, 2, O.shoe); px(ctx, 17 - fl, 42, 6, 2, O.shoe);

    // torso
    px(ctx, 8, 19 + by, 16, 15, O.top); px(ctx, 8, 19 + by, 2, 15, O.topShade);
    const d = O.detail;
    if (d === 'knit') {
      px(ctx, 13, 19 + by, 6, 14, O.inner);
      for (let y = 21; y < 33; y += 3) { px(ctx, 10, y + by, 1, 1, O.topShade); px(ctx, 21, y + by, 1, 1, O.topShade); }
      px(ctx, 12, 19 + by, 1, 15, O.topShade); px(ctx, 19, 19 + by, 1, 15, O.topShade);
    } else if (d === 'hoodie') {
      px(ctx, 11, 27 + by, 10, 5, O.topShade); px(ctx, 14, 20 + by, 1, 4, '#f3f1ec'); px(ctx, 17, 20 + by, 1, 4, '#f3f1ec'); px(ctx, 20, 22 + by, 2, 2, '#f3f1ec');
    } else if (d === 'blazer') {
      px(ctx, 13, 19 + by, 6, 8, O.inner); px(ctx, 12, 19 + by, 2, 6, O.topShade); px(ctx, 18, 19 + by, 2, 6, O.topShade);
      if (L.gender === 'male') px(ctx, 15, 20 + by, 2, 6, '#c8323a'); // red tie
      px(ctx, 15, 27 + by, 2, 1, '#d4ac4a'); px(ctx, 15, 30 + by, 2, 1, '#d4ac4a');
    } else if (d === 'gym') {
      px(ctx, 8, 24 + by, 16, 1, '#f2f2f2');
    } else if (d === 'dots') {
      for (const [x, y] of [[11, 21], [18, 23], [13, 27], [20, 29], [10, 31], [16, 31]]) px(ctx, x, y + by, 1, 1, '#ffffff');
    } else if (d === 'abaya') {
      px(ctx, 15, 20 + by, 2, 13, '#3a332f'); px(ctx, 9, 32 + by, 14, 1, '#b08a4a');
    } else if (d === 'thobe') {
      px(ctx, 15, 19 + by, 2, 6, O.topShade); px(ctx, 15, 21 + by, 2, 1, '#c9a24b');
    } else if (d === 'jersey') {
      px(ctx, 13, 23 + by, 1, 5, '#f3f1ec'); px(ctx, 15, 23 + by, 3, 1, '#f3f1ec'); px(ctx, 15, 27 + by, 3, 1, '#f3f1ec'); px(ctx, 15, 23 + by, 1, 5, '#f3f1ec'); px(ctx, 17, 23 + by, 1, 5, '#f3f1ec');
    } else if (d === 'coat') {
      px(ctx, 15, 20 + by, 1, 14, O.topShade); for (const y of [22, 26, 30]) px(ctx, 13, y + by, 1, 1, '#2a1c13');
      px(ctx, 9, 19 + by, 14, 3, '#c8323a'); px(ctx, 19, 21 + by, 3, 6, '#c8323a');
    } else if (d === 'rain') {
      for (const y of [22, 26, 30]) px(ctx, 15, y + by, 2, 1, '#8a6a1a'); px(ctx, 10, 28 + by, 3, 3, O.topShade); px(ctx, 19, 28 + by, 3, 3, O.topShade);
    } else if (d === 'beach') {
      px(ctx, 8, 26 + by, 16, 1, '#f7e7b8');
    } else if (d === 'flowers') {
      for (const [x, y, c] of [[11, 22, '#e0566b'], [18, 24, '#f0a63a'], [13, 28, '#4aa58b'], [20, 30, '#e0566b']]) px(ctx, x, y + by, 2, 2, c);
      px(ctx, 15, 19 + by, 2, 6, L.skinC); // open collar
    }

    // arms (raised arms are drawn after the head so they stay visible)
    const arm = (side, mode) => {
      const x = side < 0 ? 5 : 24, ux = side < 0 ? 3 : 26, sl = O.top, sh = O.topShade;
      if (mode === 'up') { px(ctx, ux, 6 + by, 3, 14, sl); px(ctx, ux, 6 + by, 1, 14, sh); px(ctx, ux, 3 + by, 3, 3, L.skinC); }
      else if (mode === 'wave') { px(ctx, ux, 8 + by, 3, 12, sl); px(ctx, ux + (t % 2 ? 1 : 0), 5 + by, 3, 3, L.skinC); }
      else if (mode === 'front') { px(ctx, x, 20 + by, 3, 7, sl); px(ctx, side < 0 ? 8 : 21, 26 + by, 3, 3, sl); px(ctx, side < 0 ? 11 : 18, 26 + by, 3, 3, L.skinC); }
      else { const sw = walking ? (p.frame ? side : -side) : 0; px(ctx, x, 20 + by + (sw > 0 ? 1 : 0), 3, 11, sl); px(ctx, x, 20 + by, 1, 11, sh); px(ctx, x, 31 + by + (sw > 0 ? 1 : 0), 3, 2, L.skinC); }
    };
    const holding = ['coffee', 'phone', 'laptop', 'eat'].includes(pn);
    const leftMode = pn === 'armsUp' ? 'up' : holding ? 'front' : 'down';
    const rightMode = pn === 'armsUp' || pn === 'umbrella' ? 'up' : pn === 'wave' ? 'wave' : holding ? 'front' : 'down';
    const raised = (m) => m === 'up' || m === 'wave';
    if (!raised(leftMode)) arm(-1, leftMode);
    if (!raised(rightMode)) arm(1, rightMode);

    // head
    if (L.hijab) drawHijab(ctx, head.hijabC, head.hijabShade, head.hijabFold, by);
    else if (useHood) drawHijab(ctx, O.hood, shade(O.hood, 0.86), shade(O.hood, 0.76), by);
    else drawHair(ctx, L, by, false);
    drawFace(ctx, head, O, p, by, t);
    if (!L.hijab && !useHood && L.hairStyle !== 'short') { px(ctx, 10, 3 + by, 2, 2, L.hairC); px(ctx, 19, 3 + by, 3, 1, L.hairC); } // fringe

    if (raised(leftMode)) arm(-1, leftMode);
    if (raised(rightMode)) arm(1, rightMode);
    if (O.nightcap) { px(ctx, 9, -3 + by, 14, 4, '#a9c8ec'); px(ctx, 21, -5 + by, 4, 3, '#a9c8ec'); px(ctx, 24, -6 + by, 3, 3, '#ffffff'); }
    if (O.beanie && !L.hijab) { px(ctx, 9, -2 + by, 14, 5, '#c8323a'); px(ctx, 9, 2 + by, 14, 1, '#a2262d'); px(ctx, 15, -4 + by, 2, 2, '#ffffff'); }
    if (d === 'gym') px(ctx, 8, 2 + by, 16, 2, '#4aa58b');

    // props
    if (pn === 'coffee') {
      px(ctx, 14, 23 + by, 5, 5, '#f3f1ec'); px(ctx, 19, 24 + by, 1, 2, '#f3f1ec'); px(ctx, 14, 23 + by, 5, 1, '#6b4a35');
      const s = t % 2; px(ctx, 15 + s, 20 + by, 1, 2, '#ffffffaa'); px(ctx, 17 - s, 19 + by, 1, 2, '#ffffff88');
    } else if (pn === 'phone') { px(ctx, 14, 22 + by, 4, 6, '#1c1c1c'); px(ctx, 15, 23 + by, 2, 4, '#9fe0ff'); }
    else if (pn === 'laptop') { px(ctx, 9, 27 + by, 14, 1, '#9aa0a6'); px(ctx, 11, 22 + by, 10, 5, '#6c7278'); px(ctx, 12, 23 + by, 8, 3, '#bfe6ff'); }
    else if (pn === 'umbrella') { px(ctx, 27, -6, 1, 10, '#3a3a3a'); px(ctx, 16, -9, 23, 3, '#c8323a'); px(ctx, 18, -10, 19, 1, '#c8323a'); px(ctx, 16, -6, 23, 1, '#a2262d'); }
    else if (pn === 'sweat') { px(ctx, 22, 4 + by, 1, 2, '#7ec8f0'); px(ctx, 9, 6 + by, 1, 2, '#7ec8f0'); }
  }

  function renderPerson(ctx, look, outfit, pose, t, opts) {
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = false;
    if (opts && opts.lying) {
      ctx.save();
      ctx.translate(W / 2, H - 17); ctx.rotate(-Math.PI / 2); ctx.translate(-(OX + 16), -(OY + 22));
      if (opts.pillow) { ctx.fillStyle = '#ffffff'; ctx.fillRect(OX + 6, OY - 4, 20, 5); }
      drawPerson(ctx, look, outfit, Object.assign({}, pose, { name: 'sleep' }), t);
      if (opts.blanket) { ctx.fillStyle = '#7f8fb8'; ctx.fillRect(OX + 4, OY + 20, 24, 24); ctx.fillStyle = '#64739a'; ctx.fillRect(OX + 4, OY + 20, 24, 2); }
      ctx.restore();
      return;
    }
    drawPerson(ctx, look, outfit, pose, t);
  }

  /* ---------- animals and robot (two walking frames + blink) ---------- */
  function drawAnimal(ctx, kind, pose, t) {
    ctx.clearRect(0, 0, W, H);
    const f = pose && pose.frame ? 1 : 0, blink = pose && pose.blink;
    const r = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    if (kind === 'kitten') { // small grey-and-white kitten
      const c = '#9a9aa2', s = '#7a7a82', wh = '#f4f2ee';
      r(14, 36, 20, 10, c); r(14, 42, 20, 4, wh); r(31, 30, 11, 11, c); r(31, 27, 3, 3, c); r(39, 27, 3, 3, c); r(32, 28, 1, 1, '#e8a0a8'); r(40, 28, 1, 1, '#e8a0a8');
      r(33, 36, 7, 5, wh); r(34, blink ? 34 : 33, 2, blink ? 1 : 2, '#3f7a4a'); r(38, blink ? 34 : 33, 2, blink ? 1 : 2, '#3f7a4a'); r(36, 37, 1, 1, '#e07a8a');
      r(10, 30 + f, 2, 8, c); r(8, 28 + f, 3, 3, c); // tail up
      r(16 + f, 46, 3, 4, wh); r(22 - f, 46, 3, 4, c); r(27 + f, 46, 3, 4, wh); r(31 - f, 46, 3, 4, c);
    } else if (kind === 'dog') { // tan street dog with a red collar
      const c = '#c99a5e', s = '#a87c45';
      r(10, 32, 24, 11, c); r(10, 32, 24, 2, s); r(31, 25, 12, 11, c); r(31, 23, 4, 5, s); r(40, 32, 5, 3, '#2b1d14'); r(31, 34, 9, 2, '#c8323a');
      r(34, blink ? 29 : 28, 2, blink ? 1 : 2, '#2b1d14');
      r(6, 30 + f, 5, 2, c);
      r(12 + f, 43, 3, 6, c); r(18 - f, 43, 3, 6, c); r(25 + f, 43, 3, 6, c); r(30 - f, 43, 3, 6, c);
    } else if (kind === 'pigeon') { // grey pigeon with a shiny green-purple neck
      const c = '#9aa0aa', s = '#7c828c';
      r(14, 34, 18, 10, c); r(14, 34, 18, 2, s); r(28, 26, 9, 9, c); r(28, 33, 7, 3, '#5f9a7e'); r(30, 35, 5, 1, '#8a6aa8');
      r(37, 29, 3, 2, '#d9a05a'); r(32, blink ? 29 : 28, 2, blink ? 1 : 2, '#c8323a'); r(9, 36, 6, 3, s);
      r(20 + f, 44, 2, 5, '#d66a6a'); r(25 - f, 44, 2, 5, '#d66a6a');
    } else if (kind === 'robot') { // little robot with an antenna and cyan eyes
      const c = '#b9c0c9', s = '#8f98a3';
      r(23, 10, 2, 6, s); r(22, 7, 4, 3, f ? '#ff5a5a' : '#ffb35a');
      r(14, 16, 20, 14, c); r(14, 16, 20, 2, s); r(18, blink ? 23 : 21, 4, blink ? 1 : 4, '#4ef0ff'); r(26, blink ? 23 : 21, 4, blink ? 1 : 4, '#4ef0ff');
      r(17, 32, 14, 12, c); r(20, 35, 8, 4, s); r(21, 36, 2, 2, '#4ef0ff');
      r(12, 33 + f, 4, 8, s); r(32, 33 - f, 4, 8, s);
      r(18, 44, 4, 5 - f, s); r(26, 44, 4, 4 + f, s);
    }
  }

  /* ---------- look from a photo: reads skin and hair colours only ---------- */
  function lookFromPhoto(img, base) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, 64, 64);
    const avg = (x, y, w, h) => { const d = g.getImageData(x, y, w, h).data; const s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; } const n = d.length / 4; return rgb2hex(s.map((v) => v / n)); };
    const nearest = (hex, table) => Object.entries(table).sort((a, b) => dist(hex, a[1]) - dist(hex, b[1]))[0][0];
    const dist = (a, b) => { const A = hex2rgb(a), B = hex2rgb(b); return A.reduce((t, v, i) => t + (v - B[i]) ** 2, 0); };
    const skin = nearest(avg(26, 28, 12, 10), SKINS);   // centre of the face
    const top = avg(22, 4, 20, 6);                       // top of the head: hair or hijab
    return Object.assign({}, base || {}, { skin, hair: nearest(top, HAIRS), hijabColor: (base && base.hijab) ? top : (base && base.hijabColor) || DEFAULT_LOOK.hijabColor });
  }

  const api = { W, H, OX, OY, SKINS, HAIRS, EYES, OUTFITS, DEFAULT_LOOK, makeLook, drawPerson, renderPerson, drawAnimal, lookFromPhoto, shade };
  if (typeof module !== 'undefined') module.exports = api;
  else window.RafiqArt = api;
})();
