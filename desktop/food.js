/* food.js: Rafiq's snacks as tiny 12x12 pixel drawings, plus what she says about each one.
   draw(ctx, key, x, y, scale) paints a snack anywhere: in her hands, in the panel, on the floor. */
(function () {
  const SNACKS = {
    ramen:      { name: 'Ramen', ar: 'رامن', say: ['Ramen at 2am hits different', 'Slurp. Sorry. SLURP.', 'Noodles = serotonin'] },
    cake:       { name: 'Strawberry cake', ar: 'كيكة فراولة', say: ['Strawberry cake?! You know me so well', 'One slice. Okay two.', 'This is my love language'] },
    falafel:    { name: 'Falafel', ar: 'فلافل', say: ['Falafel from the corner shop. Classic.', 'Crunchy outside, soft inside. Like me.', 'Bring the tahini!'] },
    shawarma:   { name: 'Shawarma', ar: 'شاورما', say: ['Shawarma, extra garlic. Sorry to everyone near me', 'Wrap it up, literally', 'Halal and happy'] },
    koshari:    { name: 'Koshari', ar: 'كشري', say: ['Koshari! Egypt on a plate', 'Rice, lentils, pasta. Carbs are my study buddy.'] },
    pizza:      { name: 'Pizza', ar: 'بيتزا', say: ['Pizza is a vegetable if you believe', 'Corner slice please', 'Cheese pull activated'] },
    donut:      { name: 'Donut', ar: 'دونات', say: ['A donut break is still a break', 'Sprinkles = productivity'] },
    coffee:     { name: 'Coffee', ar: 'قهوة', say: ['Kahwe! Now I can see sounds', 'Coffee loaded. Brain booting.', 'Arabic coffee, with cardamom'] },
    watermelon: { name: 'Watermelon', ar: 'بطيخ', say: ['Watermelon! Summer in Bethlehem vibes', 'Cold watermelon. Perfect.', 'Spitting seeds is a sport'] },
  };

  // each snack: list of [x, y, w, h, colour] on a 12x12 grid
  const ART = {
    ramen: [[1, 6, 10, 4, '#d9534f'], [2, 10, 8, 1, '#b9403c'], [1, 5, 10, 1, '#f3e2b5'], [2, 4, 8, 1, '#f0c95a'], [3, 3, 2, 1, '#f0c95a'], [7, 3, 3, 1, '#7bbf6a'], [5, 4, 2, 1, '#f7f2e8'], [8, 0, 1, 5, '#8a5a3c'], [10, 0, 1, 5, '#8a5a3c']],
    cake: [[2, 5, 8, 6, '#f7e3e3'], [2, 7, 8, 1, '#e88aa0'], [2, 9, 8, 1, '#e88aa0'], [2, 4, 8, 1, '#f3b8c6'], [5, 2, 2, 2, '#d8323f'], [6, 1, 1, 1, '#4f9a4a'], [1, 11, 10, 1, '#d0c8bc']],
    falafel: [[2, 4, 8, 7, '#8a5a2b'], [3, 3, 6, 1, '#8a5a2b'], [3, 11, 6, 1, '#8a5a2b'], [3, 5, 2, 1, '#a8743a'], [6, 7, 2, 1, '#6f4520'], [4, 8, 1, 1, '#5d8f3a'], [7, 5, 1, 1, '#5d8f3a']],
    shawarma: [[3, 2, 6, 9, '#e9d3a6'], [3, 2, 6, 2, '#c99a5e'], [4, 1, 4, 1, '#8a5a3c'], [4, 3, 1, 1, '#5d8f3a'], [6, 3, 1, 1, '#d8323f'], [3, 6, 6, 5, '#f4f1ea'], [3, 7, 6, 1, '#d0c8bc']],
    koshari: [[1, 7, 10, 4, '#e3dccd'], [2, 11, 8, 1, '#c8bfae'], [2, 5, 8, 2, '#c9862f'], [3, 4, 6, 1, '#b5432f'], [4, 5, 1, 1, '#7a4a22'], [7, 6, 1, 1, '#f0e0b0'], [5, 3, 2, 1, '#8a4a1f']],
    pizza: [[1, 2, 10, 2, '#c98a3e'], [2, 4, 8, 2, '#f2c14e'], [3, 6, 6, 2, '#f2c14e'], [4, 8, 4, 2, '#f2c14e'], [5, 10, 2, 1, '#f2c14e'], [3, 4, 2, 1, '#c8323a'], [6, 6, 2, 1, '#c8323a'], [5, 8, 1, 1, '#c8323a']],
    donut: [[2, 3, 8, 7, '#c98a4e'], [3, 2, 6, 1, '#c98a4e'], [3, 10, 6, 1, '#c98a4e'], [2, 3, 8, 4, '#f08fb0'], [5, 5, 2, 2, '#00000000'], [3, 4, 1, 1, '#ffffff'], [7, 3, 1, 1, '#6ac0e8'], [8, 5, 1, 1, '#f6d65a']],
    coffee: [[3, 4, 6, 7, '#f4f1ea'], [2, 11, 8, 1, '#d0c8bc'], [9, 6, 2, 3, '#f4f1ea'], [4, 4, 4, 1, '#5a3a24'], [4, 1, 1, 2, '#c8c3ba'], [6, 0, 1, 3, '#c8c3ba'], [3, 7, 6, 1, '#c8323a']],
    watermelon: [[1, 4, 10, 2, '#ef5b6b'], [2, 6, 8, 2, '#ef5b6b'], [3, 8, 6, 1, '#ef5b6b'], [2, 8, 1, 1, '#e8f3d0'], [9, 8, 1, 1, '#e8f3d0'], [3, 9, 6, 1, '#e8f3d0'], [3, 10, 6, 1, '#3f9a4a'], [3, 5, 1, 1, '#2b1d14'], [6, 6, 1, 1, '#2b1d14'], [8, 5, 1, 1, '#2b1d14']],
  };

  function draw(ctx, key, x, y, scale, bites) {
    const s = scale || 1, art = ART[key];
    if (!art) return;
    art.forEach(([ax, ay, w, h, c]) => {
      if (c === '#00000000') { ctx.clearRect(x + ax * s, y + ay * s, w * s, h * s); return; }
      ctx.fillStyle = c; ctx.fillRect(x + ax * s, y + ay * s, w * s, h * s);
    });
    // bites taken out of the top-right corner
    for (let b = 0; b < (bites || 0); b++) ctx.clearRect(x + (8 - b * 2) * s, y, 4 * s, (3 + b) * s);
  }

  window.RafiqFood = { SNACKS, draw, keys: Object.keys(SNACKS) };
})();
