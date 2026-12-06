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

    knafeh:     { name: 'Knafeh', ar: 'كنافة', say: ['Knafeh!! Nablus would be proud', 'Cheese pull of the century', 'كنافة سخنة، يا سلام'] },
    manakish:   { name: 'Manakish', ar: 'مناقيش', say: ['Zaatar manakish = brain food', 'Teta’s recipe, I swear', 'مناقيش زعتر، فطور الأبطال'] },
    kaak:       { name: 'Sesame ka’ak', ar: 'كعك بسمسم', say: ['Ka’ak from Bab al-Amud vibes', 'Ka’ak and an egg. Perfection.', 'كعك القدس، ما في أطيب'] },
    hummus:     { name: 'Hummus', ar: 'حمص', say: ['Hummus with extra olive oil', 'Dip, dip, dip', 'صحن حمص بيفتح النفس'] },
    icecream:   { name: 'Ice cream', ar: 'بوظة', say: ['Brain freeze!', 'Booza with pistachio, yes', 'Strawberry scoop for a strawberry girl'] },
    bubbletea:  { name: 'Bubble tea', ar: 'بابل تي', say: ['The pearls are the best part', 'Slurp. Boba. Happiness.', 'Bubble tea = study fuel'] },
    popcorn:    { name: 'Popcorn', ar: 'فوشار', say: ['Popcorn means we’re watching something', 'Pop pop pop', 'Salty or sweet? Both.'] },
    chocolate:  { name: 'Chocolate', ar: 'شوكولاتة', say: ['One square. Okay, the whole row.', 'Chocolate is self-care', 'شوكولاتة! بحبك'] },
    cookies:    { name: 'Cookies', ar: 'كوكيز', say: ['Cookies fresh from the oven', 'Crumbs everywhere, sorry', 'Chocolate chip supremacy'] },
    minttea:    { name: 'Mint tea', ar: 'شاي بنعنع', say: ['Shai b na’na’. Cozy.', 'Tea break, the classy way', 'شاي بالنعنع، روقان'] },
    dates:      { name: 'Dates', ar: 'تمر', say: ['Dates! Natural candy', 'Three dates, sunnah energy', 'تمر وقهوة، أحلى إشي'] },
    fries:      { name: 'Fries', ar: 'بطاطا', say: ['Fries! Salt is a food group', 'Crispy crispy', 'بطاطا مقلية، ما بتنقال لا'] },
    mango:      { name: 'Mango', ar: 'مانجا', say: ['Mango season is the best season', 'Juicy! Sticky hands though', 'مانجا! صيف'] },
    fish:       { name: 'Fish', ar: 'سمكة', pet: ['kitten'], say: ['Mrrrp! Fish!'] },
    milk:       { name: 'Milk', ar: 'حليب', pet: ['kitten'], say: ['Lap lap lap'] },
    bone:       { name: 'Bone', ar: 'عظمة', pet: ['dog'], say: ['Woof woof! A bone!'] },
    seeds:      { name: 'Seeds', ar: 'حبوب', pet: ['pigeon'], say: ['Coo coo! Seeds!'] },
    battery:    { name: 'Battery', ar: 'بطارية', pet: ['robot'], say: ['CHARGING… 100%. THANK YOU.'] },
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
    knafeh: [[1, 10, 10, 1, '#d0c8bc'], [2, 6, 8, 4, '#e8a33a'], [2, 5, 8, 1, '#f0b84e'], [3, 8, 6, 1, '#fff2d0'], [4, 5, 1, 1, '#6aa84f'], [7, 5, 1, 1, '#6aa84f'], [5, 6, 1, 1, '#c97a1e']],
    manakish: [[1, 4, 10, 6, '#d9a85e'], [2, 3, 8, 1, '#d9a85e'], [2, 10, 8, 1, '#d9a85e'], [2, 4, 8, 5, '#6b7a3a'], [3, 5, 1, 1, '#8a9a4a'], [6, 6, 1, 1, '#8a9a4a'], [8, 4, 1, 1, '#c9b26a'], [4, 7, 1, 1, '#4f5a2a']],
    kaak: [[1, 3, 10, 2, '#c98a4e'], [1, 9, 10, 2, '#c98a4e'], [1, 5, 2, 4, '#c98a4e'], [9, 5, 2, 4, '#c98a4e'], [2, 3, 1, 1, '#f3e2b5'], [5, 3, 1, 1, '#f3e2b5'], [8, 10, 1, 1, '#f3e2b5'], [1, 6, 1, 1, '#f3e2b5'], [10, 7, 1, 1, '#f3e2b5'], [4, 9, 1, 1, '#f3e2b5']],
    hummus: [[1, 6, 10, 4, '#e3dccd'], [2, 10, 8, 1, '#c8bfae'], [2, 5, 8, 2, '#e8d29a'], [5, 5, 2, 1, '#c9862f'], [3, 4, 1, 1, '#5d8f3a'], [8, 4, 1, 1, '#b5432f'], [6, 4, 1, 1, '#f0e0b0']],
    icecream: [[4, 6, 4, 2, '#d9a05a'], [5, 8, 2, 2, '#d9a05a'], [5, 10, 1, 1, '#d9a05a'], [3, 2, 6, 4, '#f3b8c6'], [4, 1, 4, 1, '#f3b8c6'], [3, 5, 6, 1, '#e88aa0'], [6, 0, 1, 1, '#d8323f']],
    bubbletea: [[3, 3, 6, 8, '#e8d2b0'], [3, 3, 6, 1, '#f4f1ea'], [4, 9, 1, 1, '#2b1d14'], [6, 8, 1, 1, '#2b1d14'], [7, 10, 1, 1, '#2b1d14'], [5, 10, 1, 1, '#2b1d14'], [7, 0, 1, 4, '#e05a8a'], [3, 11, 6, 1, '#c8bfae']],
    popcorn: [[2, 5, 8, 6, '#f4f1ea'], [3, 5, 1, 6, '#d8323f'], [6, 5, 1, 6, '#d8323f'], [9, 5, 1, 6, '#d8323f'], [2, 3, 3, 2, '#fff4c8'], [5, 2, 3, 3, '#fff4c8'], [8, 3, 2, 2, '#fff4c8'], [4, 4, 1, 1, '#f0d070']],
    chocolate: [[2, 2, 8, 9, '#6b3f24'], [2, 2, 8, 1, '#8a5a3c'], [5, 2, 1, 7, '#4f2c18'], [2, 5, 8, 1, '#4f2c18'], [2, 9, 8, 2, '#c8323a'], [2, 9, 8, 1, '#e05a5a']],
    cookies: [[2, 3, 8, 7, '#c9965e'], [3, 2, 6, 1, '#c9965e'], [3, 10, 6, 1, '#c9965e'], [4, 4, 1, 1, '#4f2c18'], [7, 5, 1, 1, '#4f2c18'], [5, 7, 1, 1, '#4f2c18'], [8, 8, 1, 1, '#4f2c18'], [3, 6, 1, 1, '#4f2c18']],
    minttea: [[4, 4, 4, 6, '#b5652a'], [3, 3, 6, 1, '#e8f3f8'], [3, 4, 1, 7, '#e8f3f8'], [8, 4, 1, 7, '#e8f3f8'], [3, 10, 6, 1, '#e8f3f8'], [5, 2, 2, 2, '#4f9a4a'], [3, 11, 6, 1, '#d0c8bc']],
    dates: [[1, 10, 10, 1, '#d0c8bc'], [2, 7, 3, 3, '#6b3a1f'], [5, 6, 3, 4, '#7a4422'], [8, 7, 2, 3, '#6b3a1f'], [3, 7, 1, 1, '#8a5a3c'], [6, 6, 1, 1, '#9a6a3c']],
    fries: [[2, 6, 8, 5, '#d8323f'], [3, 11, 6, 1, '#a2262d'], [3, 2, 1, 4, '#f2c14e'], [5, 1, 1, 5, '#f2c14e'], [7, 2, 1, 4, '#f2c14e'], [4, 3, 1, 3, '#e8b040'], [8, 3, 1, 3, '#e8b040'], [6, 2, 1, 4, '#e8b040'], [5, 8, 2, 2, '#f6d65a']],
    mango: [[2, 4, 8, 6, '#f2a93a'], [3, 3, 6, 1, '#f2a93a'], [3, 10, 6, 1, '#f2a93a'], [2, 4, 3, 3, '#f2c14e'], [8, 7, 2, 3, '#e07a3a'], [6, 1, 1, 2, '#6b4a2a'], [7, 1, 2, 1, '#4f9a4a']],
    fish: [[2, 5, 7, 3, '#8fb0c8'], [3, 4, 5, 1, '#8fb0c8'], [3, 8, 5, 1, '#8fb0c8'], [9, 4, 2, 2, '#8fb0c8'], [9, 7, 2, 2, '#8fb0c8'], [3, 5, 1, 1, '#2b1d14'], [5, 6, 3, 1, '#6f90a8']],
    milk: [[1, 8, 10, 2, '#e3dccd'], [2, 10, 8, 1, '#c8bfae'], [2, 7, 8, 1, '#ffffff'], [3, 6, 6, 1, '#f7f4ee']],
    bone: [[3, 5, 6, 2, '#f4f1ea'], [1, 4, 2, 2, '#f4f1ea'], [1, 7, 2, 2, '#f4f1ea'], [9, 4, 2, 2, '#f4f1ea'], [9, 7, 2, 2, '#f4f1ea'], [3, 7, 6, 1, '#d0c8bc']],
    seeds: [[2, 8, 8, 3, '#c9965e'], [3, 7, 6, 1, '#c9965e'], [3, 6, 1, 1, '#f3e2b5'], [5, 5, 1, 1, '#2b1d14'], [7, 6, 1, 1, '#f3e2b5'], [6, 7, 1, 1, '#2b1d14'], [4, 7, 1, 1, '#2b1d14']],
    battery: [[2, 3, 8, 6, '#3a3a3a'], [10, 5, 1, 2, '#3a3a3a'], [3, 4, 6, 4, '#4ef06a'], [5, 4, 1, 4, '#2bc04a']],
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

  const keys = Object.keys(SNACKS).filter((k) => !SNACKS[k].pet);
  const petFoods = (kind) => Object.keys(SNACKS).filter((k) => (SNACKS[k].pet || []).includes(kind));
  window.RafiqFood = { SNACKS, draw, keys, petFoods };
})();
