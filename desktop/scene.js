/* scene.js: weather scenes on a thin transparent strip above the taskbar, drawn in the same
   2x pixel style as Rafiq. Her own little cloud rains or snows on her, snow piles up on the
   taskbar, puddles form, hot days bring a beach (sun, parasol, towel), nights get stars and a
   moon, plus drifting clouds, fog and windy leaves. Cheap: one small canvas, few particles. */
(function () {
  const PX = 2;            // one art pixel = 2 screen pixels (same as Rafiq)
  const STRIP = 150;       // strip height in art pixels (300 screen px above the taskbar)

  function create(canvas) {
    const g = canvas.getContext('2d');
    let Wu = 0, Hu = STRIP; // strip size in art pixels
    let kind = 'none', w = null, preview = null, enabled = true, lowPower = false;
    let drops = [], flakes = [], splashes = [], leaves = [], stars = [], clouds = [];
    let pile = new Float32Array(1), puddles = [], snowman = null, props = null, snowSince = 0, fogT = 0, sunT = 0;
    const r = (a, b) => a + Math.random() * (b - a);
    const px = (x, y, w2, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w2, h); };

    function resize(widthCss, floorCss) {
      Wu = Math.ceil(widthCss / PX);
      canvas.width = Wu; canvas.height = Hu;
      canvas.style.width = Wu * PX + 'px'; canvas.style.height = Hu * PX + 'px';
      canvas.style.transform = `translate3d(0, ${Math.round(floorCss - Hu * PX)}px, 0)`;
      const old = pile; pile = new Float32Array(Wu); pile.set(old.subarray(0, Math.min(old.length, Wu)));
    }

    /** which scene the weather (or a preview) asks for */
    function decide() {
      const p = preview && preview.until > Date.now() ? preview : null;
      const src = p ? p.w : w;
      if (!enabled || !src) return { scene: 'none', src };
      if (src.kind === 'rain') return { scene: 'rain', src };
      if (src.kind === 'snow') return { scene: 'snow', src };
      if (src.temp >= 30 && src.isDay !== false) return { scene: 'beach', src };
      if (src.sky === 'fog') return { scene: 'fog', src };
      if (src.wind >= 30) return { scene: 'wind', src };
      if (src.isDay === false) return { scene: 'night', src };
      if (src.sky === 'cloudy') return { scene: 'cloudy', src };
      return { scene: 'none', src };
    }

    function setWeather(next) { w = next; refresh(); }
    function setPreview(k) {
      const W = { rain: { kind: 'rain', temp: 12, isDay: true }, snow: { kind: 'snow', temp: -1, isDay: true }, beach: { kind: 'hot', temp: 34, isDay: true },
        night: { kind: 'clear', temp: 18, isDay: false }, cloudy: { kind: 'clear', sky: 'cloudy', temp: 20, isDay: true }, fog: { kind: 'clear', sky: 'fog', temp: 14, isDay: true },
        wind: { kind: 'clear', wind: 45, temp: 16, isDay: true } };
      preview = k && W[k] ? { w: W[k], until: Date.now() + 90000 } : null; // previews last 90 seconds
      refresh();
    }
    function setEnabled(on) { enabled = on !== false; refresh(); }
    function setLowPower(on) { lowPower = !!on; }

    function refresh() {
      const next = decide().scene;
      if (next === kind) return;
      kind = next;
      drops = []; flakes = []; splashes = []; leaves = [];
      if (kind !== 'snow') { pile.fill(0); snowman = null; snowSince = 0; } else snowSince = performance.now();
      if (kind !== 'rain') puddles = [];
      if (kind !== 'beach') props = null;
      stars = kind === 'night' ? Array.from({ length: 26 }, () => ({ dx: r(-140, 160), y: r(6, 70), p: r(0, 6.28), s: Math.random() < 0.2 ? 2 : 1 })) : [];
      clouds = kind === 'cloudy' || kind === 'night' ? Array.from({ length: kind === 'night' ? 1 : 3 }, (_, i) => ({ dx: r(-160, 160), y: r(10, 40), v: r(0.05, 0.12) * (i % 2 ? -1 : 1), s: r(0.8, 1.3) })) : [];
      canvas.hidden = kind === 'none';
      g.clearRect(0, 0, Wu, Hu);
    }

    /* ---------- little pixel drawings ---------- */
    function cloud(x, y, s, dark) {
      const c = dark ? '#8d96a3' : '#f4f6f8', sh = dark ? '#717a87' : '#d9dee5';
      const k = (n) => Math.round(n * s);
      px(x + k(6), y, k(14), k(4), c); px(x + k(2), y + k(3), k(26), k(6), c); px(x, y + k(6), k(32), k(5), c);
      px(x + k(1), y + k(10), k(30), 1, sh);
    }
    function sun(x, y, t) {
      px(x - 5, y - 5, 10, 10, '#f6c445'); px(x - 4, y - 6, 8, 12, '#f6c445'); px(x - 6, y - 4, 12, 8, '#f6c445');
      px(x - 3, y - 3, 4, 3, '#fde68a');
      const on = Math.floor(t / 500) % 2;
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4 + (on ? Math.PI / 8 : 0);
        px(x + Math.cos(a) * 10, y + Math.sin(a) * 10, 2, 2, '#f6c445');
      }
    }
    function moon(x, y) {
      px(x - 4, y - 6, 8, 12, '#f3ecd2'); px(x - 6, y - 4, 12, 8, '#f3ecd2'); px(x - 5, y - 5, 10, 10, '#f3ecd2');
      g.clearRect(Math.round(x), Math.round(y - 6), 7, 10); // crescent bite
    }
    function parasol(x, floor) {
      px(x, floor - 34, 1, 34, '#6b4a35');
      const cols = ['#e2574c', '#f7f2e8'];
      for (let i = 0; i < 6; i++) px(x - 15 + i * 5, floor - 38 + Math.abs(2.5 - i) * 0.8, 5, 4, cols[i % 2]);
      px(x - 13, floor - 40, 26, 2, '#e2574c'); px(x - 8, floor - 42, 16, 2, '#e2574c'); px(x - 1, floor - 44, 2, 2, '#6b4a35');
    }
    function towel(x, floor) {
      for (let i = 0; i < 8; i++) px(x + i * 4, floor - 2, 4, 2, i % 2 ? '#2f8fa8' : '#f3efe2');
    }
    function snowmanAt(x, floor) {
      const c = '#f7fafc', s = '#d5e3ef';
      px(x - 6, floor - 11, 12, 11, c); px(x - 7, floor - 9, 14, 7, c); px(x - 6, floor - 3, 12, 1, s);
      px(x - 4, floor - 19, 8, 8, c); px(x - 5, floor - 17, 10, 4, c);
      px(x - 3, floor - 25, 6, 6, c); px(x - 2, floor - 26, 4, 1, c);
      px(x - 2, floor - 23, 1, 1, '#1b1b1b'); px(x + 1, floor - 23, 1, 1, '#1b1b1b'); px(x, floor - 22, 3, 1, '#e8893a');
      px(x - 4, floor - 20, 8, 2, '#c8323a'); px(x + 2, floor - 19, 2, 4, '#c8323a'); // scarf
      px(x - 4, floor - 29, 8, 3, '#2b2f36'); px(x - 5, floor - 26, 10, 1, '#2b2f36'); // hat
      px(x, floor - 16, 1, 1, '#1b1b1b'); px(x, floor - 13, 1, 1, '#1b1b1b');
      px(x - 9, floor - 18, 4, 1, '#6b4a35'); px(x + 6, floor - 18, 4, 1, '#6b4a35');
    }
    function leaf(x, y, c, f) { px(x, y, 5, 3, c); px(x + 1, y - 1, 3, 1, c); px(x + (f ? 3 : 1), y + 3, 2, 1, c); px(x + 1, y + 1, 3, 1, 'rgba(0,0,0,0.15)'); px(x + 5, y + 2, 1, 1, '#6b4a35'); }

    /* ---------- one frame ---------- */
    // host: { x (css), dir, umbrella (bool), w (css), visible }
    function frame(now, k, host) {
      if (kind === 'none' || !host.visible) { if (!canvas.hidden) canvas.hidden = true; return; }
      canvas.hidden = false;
      g.clearRect(0, 0, Wu, Hu);
      const floor = Hu, hx = host.x / PX, hw = host.w / PX, mid = hx + hw / 2;
      const rate = lowPower ? 0.5 : 1;
      const cx = mid - 18, cy = 30; // her personal cloud

      if (kind === 'night') {
        stars.forEach((s) => { const a = 0.35 + 0.65 * Math.abs(Math.sin(now / 900 + s.p)); g.globalAlpha = a; px(mid + s.dx, s.y, s.s, s.s, '#fff7d6'); });
        g.globalAlpha = 1; moon(mid + 70, 22);
      }
      if (kind === 'cloudy' || kind === 'night') {
        clouds.forEach((c) => { c.dx += c.v * k; if (c.dx > 200) c.dx = -200; if (c.dx < -200) c.dx = 200; g.globalAlpha = kind === 'night' ? 0.35 : 0.95; cloud(mid + c.dx, c.y, c.s, false); });
        g.globalAlpha = 1;
      }

      if (kind === 'rain') {
        if (Math.random() < 0.9 * rate * k) for (let i = 0; i < 2; i++) drops.push({ x: r(cx + 3, cx + 33), y: cy + 10, v: r(2.4, 3.2) });
        const umb = host.umbrella ? (host.dir > 0 ? [hx + 23, hx + 48] : [hx, hx + 25]) : null;
        const umbY = floor - 55;
        drops = drops.filter((d) => {
          d.y += d.v * k;
          if (umb && d.x >= umb[0] && d.x <= umb[1] && d.y >= umbY) { splashes.push({ x: d.x, y: umbY - 1, t: now }); return false; }
          if (d.y >= floor - 1) {
            splashes.push({ x: d.x, y: floor - 1, t: now });
            let p = puddles.find((q) => Math.abs(q.x - d.x) < 12);
            if (!p) puddles.push(p = { x: d.x, w: 4 });
            p.w = Math.min(26, p.w + 0.08);
            return false;
          }
          px(d.x, d.y, 1, 3, '#7ec8f0'); return true;
        });
        puddles.forEach((p) => { px(p.x - p.w / 2, floor - 1, p.w, 1, '#8fc6e8'); px(p.x - p.w / 2 + 2, floor - 1, Math.max(1, p.w / 3), 1, '#c9e6f7'); });
        splashes = splashes.filter((s) => { const a = now - s.t; if (a > 160) return false; px(s.x - 1 - a / 60, s.y - 1, 1, 1, '#a9d8f5'); px(s.x + 1 + a / 60, s.y - 1, 1, 1, '#a9d8f5'); return true; });
        cloud(cx, cy, 1.1, true);
      }

      if (kind === 'snow') {
        if (Math.random() < 0.45 * rate * k) flakes.push({ x: r(cx - 6, cx + 42), y: cy + 9, v: r(0.35, 0.6), p: r(0, 6.28) });
        flakes = flakes.filter((f) => {
          f.y += f.v * k; f.x += Math.sin(now / 500 + f.p) * 0.25 * k;
          const col = Math.max(0, Math.min(Wu - 1, Math.round(f.x)));
          if (f.y >= floor - pile[col] - 1) {
            for (let d = -2; d <= 2; d++) { const c = col + d; if (c >= 0 && c < Wu) pile[c] = Math.min(6, pile[c] + (d === 0 ? 0.5 : 0.18)); }
            return false;
          }
          px(f.x, f.y, 1, 1, '#ffffff'); if (Math.random() < 0.3) px(f.x + 1, f.y, 1, 1, '#e8f1f8');
          return true;
        });
        for (let x = 0; x < Wu; x++) if (pile[x] >= 0.6) { const h = Math.round(pile[x]); px(x, floor - h, 1, h, '#f7fafc'); px(x, floor - h, 1, 1, '#ffffff'); if (h > 2) px(x, floor - 1, 1, 1, '#d5e3ef'); }
        if (!snowman && now - snowSince > 90000) snowman = { x: mid + (host.dir > 0 ? -38 : 38), made: now };
        if (snowman) snowmanAt(snowman.x, floor - 1);
        cloud(cx - 4, cy, 1.25, false);
      }

      if (kind === 'beach') {
        if (!props) props = { parasol: Math.max(30, Math.min(Wu - 60, mid + (hx * 2 > Wu ? -60 : 60))) };
        props.towel = props.parasol - 14;
        sunT += k; sun(mid + 80, 22, now);
        towel(props.towel, floor);
        parasol(props.towel + 40, floor); // planted just past the towel's end
        // heat shimmer
        if (Math.floor(now / 300) % 2) for (let i = 0; i < 4; i++) px(mid - 40 + i * 25, floor - 60 - (i % 2) * 6, 3, 1, 'rgba(255,214,120,0.45)');
      }

      if (kind === 'fog') {
        fogT += 0.15 * k;
        for (let i = 0; i < 4; i++) {
          g.fillStyle = `rgba(235,238,242,${0.22 + i * 0.05})`;
          const off = (fogT * (i % 2 ? 1 : -0.7) + i * 90) % (Wu + 200) - 100;
          for (let x = -200; x < Wu + 200; x += 160) g.fillRect(Math.round(x + off), floor - 12 - i * 9, 110, 6);
        }
      }

      if (kind === 'wind') {
        if (leaves.length < (lowPower ? 4 : 8) && Math.random() < 0.05 * k) leaves.push({ x: -6, y: r(floor - 70, floor - 8), v: r(1.6, 2.6), p: r(0, 6.28), c: ['#d98a3a', '#c8562f', '#7fa65a', '#e2b04a'][Math.floor(r(0, 4))] });
        leaves = leaves.filter((l) => {
          l.x += l.v * k; l.y += Math.sin(now / 260 + l.p) * 0.5 * k + 0.05 * k;
          leaf(l.x, l.y, l.c, Math.floor(now / 200 + l.p) % 2);
          return l.x < Wu + 6 && l.y < floor;
        });
        // gusts
        for (let i = 0; i < 3; i++) { const gx = ((now / 6 + i * 300) % (Wu + 80)) - 40; px(gx, floor - 30 - i * 14, 14, 1, 'rgba(255,255,255,0.55)'); }
      }
    }

    return {
      resize, setWeather, setPreview, setEnabled, setLowPower, frame,
      get kind() { return kind; },
      get active() { return kind !== 'none'; },
      get weather() { return decide().src; },
      get previewing() { return !!(preview && preview.until > Date.now()); },
      get towelX() { return props ? props.towel * PX : null; }, // css px, for sunbathing
      get snowman() { return !!snowman; },
    };
  }

  window.RafiqScene = { create };
})();
