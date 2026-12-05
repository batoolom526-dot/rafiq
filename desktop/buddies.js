/* buddies.js: who visits, how they look, and what they say.
   Edit freely: names, looks (see art.js for options) and scripts. Each user can have their own list. */
(function () {
  const BUDDIES = [
    // cousins
    { id: 'anoud',  name: 'Anoud',  kind: 'person', role: 'cousin', outfit: 'hoodie', look: { gender: 'female', skin: 'light', hijab: true, hijabColor: '#c9a6c9' } },
    { id: 'narees', name: 'Narees', kind: 'person', role: 'cousin', outfit: 'usual',  look: { gender: 'female', skin: 'tan', hijab: true, hijabColor: '#8fb3d9' } },
    { id: 'donia',  name: 'Donia',  kind: 'person', role: 'cousin', outfit: 'blazer', look: { gender: 'female', skin: 'light', hijab: false, hair: 'darkBrown', hairStyle: 'long' } },
    { id: 'aboud',  name: 'Aboud',  kind: 'person', role: 'cousin', outfit: 'jersey', look: { gender: 'male', skin: 'olive', hijab: false, hair: 'black', hairStyle: 'short', beard: false } },
    // friends
    { id: 'sadeen', name: 'Sadeen', kind: 'person', role: 'friend', outfit: 'usual',  look: { gender: 'female', skin: 'light', hijab: true, hijabColor: '#e8c7b8' } },
    { id: 'hadeel', name: 'Hadeel', kind: 'person', role: 'friend', outfit: 'hoodie', look: { gender: 'female', skin: 'tan', hijab: true, hijabColor: '#3f4456' } },
    { id: 'nadin',  name: 'Nadin',  kind: 'person', role: 'friend', outfit: 'usual',  look: { gender: 'female', skin: 'porcelain', hijab: false, hair: 'brown', hairStyle: 'bun' } },
    { id: 'hala',   name: 'Hala',   kind: 'person', role: 'friend', outfit: 'blazer', look: { gender: 'female', skin: 'olive', hijab: true, hijabColor: '#b98d4a', glasses: true } },
    { id: 'manar',  name: 'Manar',  kind: 'person', role: 'friend', outfit: 'gym',    look: { gender: 'female', skin: 'light', hijab: false, hair: 'black', hairStyle: 'curly' } },
    { id: 'mo',     name: 'Mo',     kind: 'person', role: 'friend', outfit: 'hoodie', look: { gender: 'male', skin: 'tan', hijab: false, hair: 'black', hairStyle: 'short', beard: true, glasses: true } },
    // visitors
    { id: 'rider',  name: 'Delivery', kind: 'person', role: 'delivery', outfit: 'rain', look: { gender: 'male', skin: 'brown', hijab: false, hair: 'black', hairStyle: 'short' }, brings: 'food' },
    // animals
    { id: 'lulu',   name: 'Lulu',   kind: 'kitten', role: 'pet' },
    { id: 'zaatar', name: 'Zaatar', kind: 'dog',    role: 'street dog' },
    { id: 'kaak',   name: 'Kaak',   kind: 'pigeon', role: 'pigeon' },
    { id: 'bolt',   name: 'Bolt',   kind: 'robot',  role: 'robot' },
  ];

  /* short scripted chats: lines alternate buddy / Rafiq. {name} = the user's name */
  const SCRIPTS = {
    cousin: [
      ['Yalla, are you studying or pretending?', 'Pretending with style.', 'Same. Teta asked about you.', 'Tell her I’m locked in.'],
      ['Shu, coffee break?', 'Only if it’s a 5 minute break.', 'Deal. You’re paying.', 'Mafi masari. Next time.'],
    ],
    friend: [
      ['How’s the exam prep going?', 'One tiny step at a time.', 'Proud of you fr.', 'We’re so back.'],
      ['Wanna study together later?', 'Yes. You bring snacks.', 'Strawberry cake?', 'Now you’re speaking my language.'],
    ],
    delivery: [['Order for {name}!', 'Finally! I’m starving.', 'Enjoy, ya habibti.', 'Shukran!']],
    pet: [['Mew.', 'Lulu! Did you eat?', 'Mew mew.', 'Okay okay, one treat.']],
    'street dog': [['Woof!', 'Zaatar! Good boy.', 'Woof woof.', 'No, you can’t have my falafel.']],
    pigeon: [['Coo.', 'Kaak, you again?', 'Coo coo.', 'Bethlehem’s finest pigeon.']],
    robot: [['BEEP. FOCUS LEVEL: LOW.', 'Rude, Bolt.', 'RECOMMENDATION: 5 MINUTES.', 'Fine. Starting now.']],
  };

  const api = { BUDDIES, SCRIPTS };
  if (typeof module !== 'undefined') module.exports = api;
  else window.RafiqBuddies = api;
})();
