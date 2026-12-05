/* lines.js: everything Rafiq says. Edit freely. {name} = the user's name.
   Every list is a shuffled deck: each line plays once before reshuffling, saved across restarts. */
(function () {
  const LINES = {
    hello: ['Hi!', 'Heyyy', 'Marhaba!', 'You called?', 'Present!', 'Ahlan ya {name}'],
    drag: ['Put me down!', 'Nazzilni!', 'I’m scared of heights', 'Careful with the hijab!', 'Weeee', 'This is not a ride'],
    landed: ['I’m okay.', 'Ouch. Fine.', 'Stuck the landing.', 'Ten out of ten.'],
    slang: [
      'Gng we cooked fr', 'Ts so tuff', 'Aura +1000', 'We’re so back', 'Lowkey locked in', 'Main character energy',
      'No cap, you got this', 'It’s giving productive', 'Understood the assignment', 'Slay, but make it studying',
      'W behaviour', 'Real ones take 5 minute breaks', 'Rent free in my head: your deadline',
    ],
    local: [
      'Yalla, khalasna?', 'Shu, ba’d ma bdeet?', 'Wallah inti qaddaha', 'Shway shway, bas bdi', 'Ya zalameh, five minutes bas',
      'Kahwe? Ah kahwe.', 'Teta would be proud', 'Mish mushkleh, bnirja’ nbalesh', 'Khalliki ma’i, khatwe khatwe',
    ],
    idle: [
      'Just checking on you', 'Drink some water?', 'You’re doing better than you think', 'One small step, that’s all',
      'Stretch break soon?', 'I believe in you. Slightly more than you do.', 'Is that a tab or a whole life?',
    ],
  };

  const JOKES = [
    ['Why did the student eat her homework?', 'The teacher said it was a piece of cake.'],
    ['Why was the math book sad?', 'It had too many problems.'],
    ['What do you call a sleeping dinosaur?', 'A dino-snore.'],
    ['Why don’t eggs tell jokes?', 'They’d crack each other up.'],
    ['Why did the scarecrow win an award?', 'He was outstanding in his field.'],
    ['What do falafels do before exams?', 'They get a little fried.'],
  ];

  /* deck: shuffled once, played in order, reshuffled at the end; never repeats the last one first */
  function deck(key, items) {
    const store = 'rafiq-deck-' + key;
    let st;
    try { st = JSON.parse(localStorage.getItem(store) || 'null'); } catch { st = null; }
    if (!st || st.n !== items.length) st = { n: items.length, order: [], pos: 0, last: -1 };
    if (st.pos >= st.order.length) {
      const order = items.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      if (order.length > 1 && order[0] === st.last) [order[0], order[1]] = [order[1], order[0]];
      st.order = order; st.pos = 0;
    }
    const idx = st.order[st.pos++];
    st.last = idx;
    try { localStorage.setItem(store, JSON.stringify(st)); } catch {}
    return items[idx];
  }

  const api = {
    LINES, JOKES,
    say(key, name) { return deck(key, LINES[key]).replace('{name}', name || ''); },
    joke() { return deck('jokes', JOKES); },
  };
  window.RafiqLines = api;
})();
