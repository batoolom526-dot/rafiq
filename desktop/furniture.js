/* furniture.js: pixel furniture around her (desk + chair + lamp, bed + bedside table, sofa,
   breakfast tray). Two layers: "back" is drawn behind her, "front" in front of her, so she can
   sit at the desk or be tucked into bed. 96 x 60 art pixels, shown at 2x, centred on her. */
(function () {
  const FW = 96, FH = 60, C = 48; // C = her centre
  // how far to move her down (art px) so she sits at the desk / on the sofa / in bed
  const SINK = { desk: 3, sofa: 5, breakfast: 4, bed: 0, none: 0 };

  function rect(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }

  function desk(b, f, t) {
    // chair behind her
    rect(b, C - 16, 26, 32, 3, '#5a3a24'); rect(b, C - 15, 29, 30, 14, '#7a4e2e'); rect(b, C - 15, 29, 30, 1, '#94603a');
    rect(b, C - 13, 43, 2, 17, '#4a3020'); rect(b, C + 11, 43, 2, 17, '#4a3020');
    // desk in front of her
    rect(f, 4, 40, 88, 3, '#8a5a3c'); rect(f, 4, 40, 88, 1, '#a8743a'); rect(f, 4, 43, 88, 2, '#6b4426');
    rect(f, 6, 45, 3, 15, '#6b4426'); rect(f, 87, 45, 3, 15, '#6b4426');
    rect(f, 14, 45, 68, 15, '#7a4e2e'); rect(f, 14, 45, 68, 1, '#5a3a24'); // front panel hides her legs
    rect(f, 64, 47, 16, 6, '#8a5a3c'); rect(f, 71, 49, 3, 1, '#d9b26a'); // drawer
    // laptop (we see the back of the lid)
    rect(f, C - 9, 33, 18, 7, '#9aa0a6'); rect(f, C - 9, 33, 18, 1, '#b9c0c9'); rect(f, C - 1, 35, 2, 2, '#f6f1e7'); rect(f, C - 10, 39, 20, 1, '#7c828a');
    // lamp with a warm glow
    rect(f, 12, 39, 8, 1, '#3a3a3a'); rect(f, 15, 28, 1, 11, '#3a3a3a'); rect(f, 10, 23, 10, 5, '#f0c95a'); rect(f, 11, 22, 8, 1, '#f0c95a');
    if (t % 2) rect(f, 11, 28, 8, 1, '#fff2b0');
    // mug and books
    rect(f, 70, 35, 5, 5, '#f4f1ea'); rect(f, 75, 36, 1, 2, '#f4f1ea'); rect(f, 70, 35, 5, 1, '#6b4a35');
    rect(f, 79, 36, 10, 2, '#4a7aa8'); rect(f, 80, 34, 9, 2, '#c8323a'); rect(f, 79, 32, 10, 2, '#4f9a6a');
  }

  function bed(b, f, t, opts) {
    // headboard on the left (her head is on the left when she lies down)
    rect(b, 14, 30, 5, 30, '#7a4e2e'); rect(b, 14, 30, 5, 1, '#94603a');
    rect(b, 16, 47, 58, 6, '#f4f1ea'); rect(b, 16, 47, 58, 1, '#ffffff'); // mattress
    rect(b, 16, 53, 60, 4, '#8a5a3c'); rect(b, 17, 57, 3, 3, '#6b4426'); rect(b, 71, 57, 3, 3, '#6b4426');
    rect(b, 72, 42, 4, 15, '#7a4e2e'); // footboard
    // bedside table with a lamp and a book
    rect(b, 80, 44, 14, 3, '#8a5a3c'); rect(b, 81, 47, 12, 10, '#7a4e2e'); rect(b, 86, 51, 2, 1, '#d9b26a'); rect(b, 82, 57, 2, 3, '#6b4426'); rect(b, 90, 57, 2, 3, '#6b4426');
    rect(b, 86, 36, 1, 8, '#3a3a3a'); rect(b, 83, 32, 7, 4, opts.lampOn ? '#f0c95a' : '#c9b88a'); rect(b, 82, 43, 6, 1, '#4a7aa8');
    if (opts.zzz) { // floating Zzz
      const k = t % 3, z = '#7f8fb8';
      rect(f, 26 + k, 26 - k * 3, 4, 1, z); rect(f, 28 + k, 27 - k * 3, 1, 1, z); rect(f, 27 + k, 28 - k * 3, 1, 1, z); rect(f, 26 + k, 29 - k * 3, 4, 1, z);
      rect(f, 33, 18 - k, 3, 1, z); rect(f, 34, 19 - k, 1, 1, z); rect(f, 33, 20 - k, 3, 1, z);
    }
  }

  function breakfast(b, f, t) {
    bed(b, f, t, { lampOn: true });
    // blanket over her legs (front) and a tray table with tea and manakish
    rect(f, 19, 44, 53, 9, '#7f8fb8'); rect(f, 19, 44, 53, 2, '#64739a'); rect(f, 19, 50, 53, 1, '#9aa8cc');
    rect(f, 16, 53, 60, 7, '#8a5a3c'); rect(f, 16, 53, 60, 1, '#a8743a'); // bed frame in front
    rect(f, C - 24, 42, 48, 2, '#a8743a'); rect(f, C - 22, 44, 2, 5, '#8a5a3c'); rect(f, C + 20, 44, 2, 5, '#8a5a3c');
    if (window.RafiqFood) { window.RafiqFood.draw(f, 'minttea', C - 23, 30, 1); window.RafiqFood.draw(f, 'manakish', C + 11, 30, 1); }
  }

  function sofa(b, f, t, opts) {
    rect(b, 6, 28, 84, 16, '#b0855a'); rect(b, 6, 28, 84, 2, '#c49a6c'); rect(b, 47, 30, 1, 13, '#9a7048'); // back cushions
    rect(b, 2, 34, 9, 22, '#9a7048'); rect(b, 85, 34, 9, 22, '#9a7048'); rect(b, 2, 34, 9, 2, '#b0855a'); rect(b, 85, 34, 9, 2, '#b0855a'); // arms
    rect(f, 10, 46, 76, 11, '#c49a6c'); rect(f, 10, 46, 76, 1, '#d6b088'); rect(f, 47, 47, 1, 10, '#b0855a'); // seat front
    rect(f, 6, 54, 84, 6, '#8a5a3c'); rect(f, 6, 54, 84, 1, '#9a6a44');
    rect(b, 74, 36, 9, 8, '#e0566b'); rect(b, 75, 37, 7, 6, '#ec7a8a'); // a pillow
    if (opts.zzz) { const k = t % 3, z = '#7f8fb8'; rect(f, 58 + k, 20 - k * 2, 4, 1, z); rect(f, 60 + k, 21 - k * 2, 1, 1, z); rect(f, 59 + k, 22 - k * 2, 1, 1, z); rect(f, 58 + k, 23 - k * 2, 4, 1, z); }
  }

  /** paint a spot. opts: { zzz, lampOn } */
  function draw(back, front, spot, t, opts) {
    back.clearRect(0, 0, FW, FH); front.clearRect(0, 0, FW, FH);
    back.imageSmoothingEnabled = front.imageSmoothingEnabled = false;
    const o = opts || {};
    if (spot === 'desk') desk(back, front, t);
    else if (spot === 'bed') bed(back, front, t, { zzz: o.zzz !== false, lampOn: false });
    else if (spot === 'breakfast') breakfast(back, front, t);
    else if (spot === 'sofa') sofa(back, front, t, o);
  }

  /* a parachute above her: canopy + strings to her hands */
  function chute(g, t) {
    g.clearRect(0, 0, 48, 30);
    const sway = t % 2;
    const cols = ['#c8323a', '#fff7e0', '#c8323a', '#fff7e0', '#c8323a'];
    for (let i = 0; i < 5; i++) rect(g, 6 + i * 7 + sway, 4, 7, 6, cols[i]);
    rect(g, 9 + sway, 2, 30, 2, '#c8323a'); rect(g, 14 + sway, 1, 20, 1, '#a2262d');
    rect(g, 6 + sway, 10, 36, 1, '#8a2027');
    g.fillStyle = '#3a3a3a';
    for (const [x0, x1] of [[7, 13], [41, 35]]) for (let y = 11; y < 30; y++) g.fillRect(Math.round(x0 + (x1 - x0) * (y - 11) / 19) + sway, y, 1, 1);
  }

  window.RafiqFurniture = { FW, FH, SINK, draw, chute };
})();
