/* art.js: every character is drawn in code, rectangle by rectangle.
   People are 32x44 bodies on a 48x54 canvas (room above for an umbrella and jumps), shown at 2x.
   drawPerson(ctx, look, outfit, pose, t) and renderPerson(...) which can also draw lying down. */
(function () {
  const W = 48, H = 54, OX = 8, OY = 9; // body box origin inside the canvas

  // ---------- Rafiq's look (from the character sheet) ----------
  const LOOK = {
    skin: '#efc6a4', skinShade: '#d9a586', blush: '#e8a59a',
    brow: '#4a2d22', eye: '#2a1b16', eyeHi: '#ffffff', lip: '#b8545a', mouth: '#5b2328',
    hijab: '#f3f0e8', hijabShade: '#d8d3c6', hijabEdge: '#bfb8a8',
  };

  // ---------- outfits (colors + small details drawn in code) ----------
  const OUTFITS = {
    usual:   { name: 'Cream cardigan', top: '#ecdf9f', topShade: '#cdbf7d', inner: '#f8f6ef', bottom: '#b8a487', bottomShade: '#9b886c', shoe: '#6b4a35', detail: 'knit' },
    hoodie:  { name: 'Hoodie', top: '#7f8fb8', topShade: '#64739a', inner: '#7f8fb8', bottom: '#3f4456', bottomShade: '#30343f', shoe: '#e9e6df', detail: 'hoodie' },
    blazer:  { name: 'Blazer', top: '#2f3a4f', topShade: '#222a3a', inner: '#f8f6ef', bottom: '#2f3a4f', bottomShade: '#222a3a', shoe: '#1c1c1c', detail: 'blazer' },
    gym:     { name: 'Gym', top: '#4aa58b', topShade: '#368070', inner: '#4aa58b', bottom: '#2b2f36', bottomShade: '#1e2126', shoe: '#f2f2f2', detail: 'gym', hijab: '#2b2f36', hijabShade: '#1e2126' },
    pajamas: { name: 'Pajamas', top: '#a9c8ec', topShade: '#88a9d0', inner: '#a9c8ec', bottom: '#a9c8ec', bottomShade: '#88a9d0', shoe: '#a9c8ec', detail: 'dots', nightcap: true },
    abaya:   { name: 'Abaya (Friday)', top: '#2a2522', topShade: '#1b1715', inner: '#2a2522', bottom: '#2a2522', bottomShade: '#1b1715', shoe: '#8c6b46', detail: 'abaya', hijab: '#2a2522', hijabShade: '#1b1715' },
    jersey:  { name: 'Match jersey', top: '#c8323a', topShade: '#a2262d', inner: '#c8323a', bottom: '#f3f1ec', bottomShade: '#d3d0c8', shoe: '#1c1c1c', detail: 'jersey' },
    winter:  { name: 'Winter coat', top: '#7a5136', topShade: '#5e3d28', inner: '#7a5136', bottom: '#3d3a36', bottomShade: '#2c2a27', shoe: '#3b2a1f', detail: 'coat' },
    rain:    { name: 'Raincoat', top: '#f1c93a', topShade: '#cfa722', inner: '#f1c93a', bottom: '#f1c93a', bottomShade: '#cfa722', shoe: '#3e8a4a', detail: 'rain', hijab: '#f1c93a', hijabShade: '#cfa722' },
    beach:   { name: 'Beach (burkini)', top: '#2f8fa8', topShade: '#24738a', inner: '#2f8fa8', bottom: '#2f8fa8', bottomShade: '#24738a', shoe: '#e7b35a', detail: 'beach', hijab: '#2f8fa8', hijabShade: '#24738a', shades: true },
  };

  function px(ctx, x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(OX + x, OY + y, w, h); }

  /* pose: { name, frame (0/1 walking), blink, talk (0/1), smile } */
  function drawPerson(ctx, look, outfit, pose, t) {
    const L = look || LOOK;
    const O = OUTFITS[outfit] || OUTFITS.usual;
    const p = pose || { name: 'stand' };
    const hij = O.hijab || L.hijab, hijS = O.hijabShade || L.hijabShade;
    const walking = p.name === 'walk';
    const bob = walking && p.frame ? 1 : 0;
    const by = bob; // everything above the legs moves with the bob

    // ---- legs / skirt ----
    const legY = 33;
    if (O.detail === 'abaya') {
      px(ctx, 9, legY, 14, 9, O.bottom); px(ctx, 9, legY, 2, 9, O.bottomShade);
    } else {
      // long wide trousers or skirt, two legs for walking
      const l = walking ? (p.frame ? -1 : 1) : 0;
      px(ctx, 10 + l, legY, 5, 9, O.bottom); px(ctx, 17 - l, legY, 5, 9, O.bottom);
      px(ctx, 10 + l, legY, 1, 9, O.bottomShade); px(ctx, 17 - l, legY, 1, 9, O.bottomShade);
      if (O.detail === 'jersey') { px(ctx, 10 + l, legY + 5, 5, 4, L.skin === '' ? O.bottom : '#c8323a'); px(ctx, 17 - l, legY + 5, 5, 4, '#c8323a'); }
    }
    const fl = walking ? (p.frame ? -1 : 1) : 0;
    px(ctx, 9 + fl, 42, 6, 2, O.shoe); px(ctx, 17 - fl, 42, 6, 2, O.shoe);

    // ---- torso ----
    px(ctx, 8, 19 + by, 16, 15, O.top);
    px(ctx, 8, 19 + by, 2, 15, O.topShade);
    if (O.detail === 'knit') {
      px(ctx, 13, 19 + by, 6, 14, O.inner);                 // white top showing
      for (let y = 21; y < 33; y += 3) { px(ctx, 10, y + by, 1, 1, O.topShade); px(ctx, 21, y + by, 1, 1, O.topShade); }
      px(ctx, 12, 19 + by, 1, 15, O.topShade); px(ctx, 19, 19 + by, 1, 15, O.topShade); // cardigan edges
    } else if (O.detail === 'hoodie') {
      px(ctx, 11, 27 + by, 10, 5, O.topShade);               // front pocket
      px(ctx, 14, 20 + by, 1, 4, '#f3f1ec'); px(ctx, 17, 20 + by, 1, 4, '#f3f1ec'); // drawstrings
      px(ctx, 20, 22 + by, 2, 2, '#f3f1ec');                // small logo
    } else if (O.detail === 'blazer') {
      px(ctx, 13, 19 + by, 6, 8, O.inner);
      px(ctx, 12, 19 + by, 2, 6, O.topShade); px(ctx, 18, 19 + by, 2, 6, O.topShade); // lapels
      px(ctx, 15, 27 + by, 2, 1, '#d4ac4a'); px(ctx, 15, 30 + by, 2, 1, '#d4ac4a');     // gold buttons
    } else if (O.detail === 'gym') {
      px(ctx, 8, 24 + by, 16, 1, '#f2f2f2');                // stripe
    } else if (O.detail === 'dots') {
      for (const [x, y] of [[11, 21], [18, 23], [13, 27], [20, 29], [10, 31], [16, 31]]) px(ctx, x, y + by, 1, 1, '#ffffff');
    } else if (O.detail === 'abaya') {
      px(ctx, 15, 20 + by, 2, 13, '#3a332f');               // front seam
      px(ctx, 9, 32 + by, 14, 1, '#b08a4a');                // gold trim
    } else if (O.detail === 'jersey') {
      px(ctx, 13, 23 + by, 1, 5, '#f3f1ec'); px(ctx, 15, 23 + by, 3, 1, '#f3f1ec'); px(ctx, 15, 27 + by, 3, 1, '#f3f1ec'); px(ctx, 15, 23 + by, 1, 5, '#f3f1ec'); px(ctx, 17, 23 + by, 1, 5, '#f3f1ec'); // "10"
    } else if (O.detail === 'coat') {
      px(ctx, 15, 20 + by, 1, 14, O.topShade);
      for (const y of [22, 26, 30]) px(ctx, 13, y + by, 1, 1, '#2a1c13');
      px(ctx, 9, 19 + by, 14, 3, '#c8323a');                // scarf
      px(ctx, 19, 21 + by, 3, 6, '#c8323a');
    } else if (O.detail === 'rain') {
      for (const y of [22, 26, 30]) px(ctx, 15, y + by, 2, 1, '#8a6a1a'); // toggles
      px(ctx, 10, 28 + by, 3, 3, O.topShade); px(ctx, 19, 28 + by, 3, 3, O.topShade); // pockets
    } else if (O.detail === 'beach') {
      px(ctx, 8, 26 + by, 16, 1, '#f7e7b8');
    }

    // ---- arms ----
    const arm = (side, mode) => {
      const x = side < 0 ? 5 : 24;
      const sleeve = O.top, sh = O.topShade;
      const ux = side < 0 ? 3 : 26;
      if (mode === 'up') {
        px(ctx, ux, 6 + by, 3, 14, sleeve); px(ctx, ux, 6 + by, 1, 14, sh); px(ctx, ux, 3 + by, 3, 3, L.skin);
      } else if (mode === 'wave') {
        px(ctx, ux, 8 + by, 3, 12, sleeve); px(ctx, ux + (t % 2 ? 1 : 0), 5 + by, 3, 3, L.skin);
      } else if (mode === 'front') {
        px(ctx, x, 20 + by, 3, 7, sleeve); px(ctx, side < 0 ? 8 : 21, 26 + by, 3, 3, sleeve); px(ctx, side < 0 ? 11 : 18, 26 + by, 3, 3, L.skin);
      } else {
        const swing = walking ? (p.frame ? side : -side) : 0;
        px(ctx, x, 20 + by + (swing > 0 ? 1 : 0), 3, 11, sleeve); px(ctx, x, 20 + by, 1, 11, sh);
        px(ctx, x, 31 + by + (swing > 0 ? 1 : 0), 3, 2, L.skin);
      }
    };
    const pn = p.name;
    const leftMode = pn === 'armsUp' ? 'up' : ['coffee', 'phone', 'laptop'].includes(pn) ? 'front' : 'down';
    const rightMode = pn === 'armsUp' ? 'up' : pn === 'wave' ? 'wave' : pn === 'umbrella' ? 'up' : ['coffee', 'phone', 'laptop'].includes(pn) ? 'front' : 'down';
    const raised = (m) => m === 'up' || m === 'wave';
    if (!raised(leftMode)) arm(-1, leftMode);
    if (!raised(rightMode)) arm(1, rightMode);

    // ---- hijab (drapes over the shoulders) + face ----
    px(ctx, 8, 0 + by, 16, 16, hij);                       // head wrap
    px(ctx, 7, 3 + by, 1, 12, hij); px(ctx, 24, 3 + by, 1, 12, hij);
    px(ctx, 9, -1 + by, 14, 1, hij);
    px(ctx, 6, 14 + by, 20, 6, hij);                       // drape over shoulders
    px(ctx, 6, 14 + by, 2, 6, hijS); px(ctx, 8, 0 + by, 1, 15, hijS);
    px(ctx, 9, 19 + by, 14, 1, hijS);                      // drape edge
    // face oval
    px(ctx, 11, 3 + by, 10, 11, L.skin);
    px(ctx, 10, 4 + by, 1, 9, L.skin); px(ctx, 21, 4 + by, 1, 9, L.skin);
    px(ctx, 12, 14 + by, 8, 1, L.skin);
    px(ctx, 11, 3 + by, 10, 1, hijS);                      // hijab rim on the forehead
    px(ctx, 20, 5 + by, 1, 8, L.skinShade);                // side shading
    // brows
    px(ctx, 12, 6 + by, 3, 1, L.brow); px(ctx, 17, 6 + by, 3, 1, L.brow);
    // eyes (relaxed lids, blink)
    if (p.blink || pn === 'sleep') {
      px(ctx, 12, 8 + by, 3, 1, L.eye); px(ctx, 17, 8 + by, 3, 1, L.eye);
    } else if (O.shades) {
      px(ctx, 11, 7 + by, 10, 3, '#1c1c1c'); px(ctx, 12, 7 + by, 2, 1, '#5a5a5a');
    } else {
      px(ctx, 12, 7 + by, 3, 3, '#ffffff'); px(ctx, 17, 7 + by, 3, 3, '#ffffff');
      px(ctx, 13, 7 + by, 2, 3, L.eye); px(ctx, 18, 7 + by, 2, 3, L.eye);
      px(ctx, 13, 7 + by, 1, 1, L.eyeHi); px(ctx, 18, 7 + by, 1, 1, L.eyeHi);
      px(ctx, 12, 7 + by, 3, 1, L.skinShade); px(ctx, 17, 7 + by, 3, 1, L.skinShade); // upper lids
    }
    // nose + cheeks
    px(ctx, 16, 9 + by, 1, 2, L.skinShade);
    px(ctx, 11, 10 + by, 2, 1, L.blush); px(ctx, 19, 10 + by, 2, 1, L.blush);
    // mouth
    if (p.talk) { px(ctx, 14, 12 + by, 4, 2, L.mouth); px(ctx, 15, 13 + by, 2, 1, L.lip); }
    else if (p.smile || pn === 'wave' || pn === 'armsUp') { px(ctx, 14, 12 + by, 4, 1, L.lip); px(ctx, 13, 11 + by, 1, 1, L.lip); px(ctx, 18, 11 + by, 1, 1, L.lip); }
    else px(ctx, 14, 12 + by, 4, 1, L.lip);

    if (raised(leftMode)) arm(-1, leftMode);
    if (raised(rightMode)) arm(1, rightMode);
    if (O.nightcap) { px(ctx, 9, -3 + by, 14, 4, '#a9c8ec'); px(ctx, 21, -5 + by, 4, 3, '#a9c8ec'); px(ctx, 24, -6 + by, 3, 3, '#ffffff'); }
    if (O.detail === 'gym') px(ctx, 8, 2 + by, 16, 2, '#4aa58b'); // headband

    // ---- props ----
    if (pn === 'coffee') {
      px(ctx, 14, 23 + by, 5, 5, '#f3f1ec'); px(ctx, 19, 24 + by, 1, 2, '#f3f1ec'); px(ctx, 14, 23 + by, 5, 1, '#6b4a35');
      const s = t % 2; px(ctx, 15 + s, 20 + by, 1, 2, '#ffffffaa'); px(ctx, 17 - s, 19 + by, 1, 2, '#ffffff88'); // steam
    } else if (pn === 'phone') {
      px(ctx, 14, 22 + by, 4, 6, '#1c1c1c'); px(ctx, 15, 23 + by, 2, 4, '#9fe0ff');
    } else if (pn === 'laptop') {
      px(ctx, 9, 27 + by, 14, 1, '#9aa0a6'); px(ctx, 11, 22 + by, 10, 5, '#6c7278'); px(ctx, 12, 23 + by, 8, 3, '#bfe6ff');
    } else if (pn === 'umbrella') {
      px(ctx, 25, -6, 1, 26, '#3a3a3a');
      px(ctx, 14, -9, 23, 3, '#c8323a'); px(ctx, 16, -10, 19, 1, '#c8323a'); px(ctx, 14, -6, 23, 1, '#a2262d');
    } else if (pn === 'sweat') {
      px(ctx, 22, 4 + by, 1, 2, '#7ec8f0'); px(ctx, 9, 6 + by, 1, 2, '#7ec8f0');
    }
  }

  /* renderPerson: clears the canvas, then draws upright or lying down (sleep / tan). */
  function renderPerson(ctx, look, outfit, pose, t, opts) {
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = false;
    if (opts && opts.lying) {
      ctx.save();
      ctx.translate(W / 2, H - 17);
      ctx.rotate(-Math.PI / 2);
      ctx.translate(-(OX + 16), -(OY + 22));
      if (opts.pillow) { ctx.fillStyle = '#ffffff'; ctx.fillRect(OX + 6, OY - 4, 20, 5); }
      drawPerson(ctx, look, outfit, Object.assign({}, pose, { name: 'sleep' }), t);
      if (opts.blanket) { ctx.fillStyle = '#7f8fb8'; ctx.fillRect(OX + 4, OY + 20, 24, 24); ctx.fillStyle = '#64739a'; ctx.fillRect(OX + 4, OY + 20, 24, 2); }
      ctx.restore();
      return;
    }
    drawPerson(ctx, look, outfit, pose, t);
  }

  const api = { W, H, LOOK, OUTFITS, drawPerson, renderPerson };
  if (typeof module !== 'undefined') module.exports = api;
  else window.RafiqArt = api;
})();
