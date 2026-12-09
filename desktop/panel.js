/* panel.js: the small window where you talk to Rafiq and set her up. Every change is saved through
   the main process and applied to her on the taskbar right away. */
(function () {
  const A = window.RafiqArt, Lines = window.RafiqLines, Food = window.RafiqFood, Voice = window.RafiqVoice;
  const bridge = window.rafiqBridge;
  const $ = (id) => document.getElementById(id);
  let settings = {}, linked = false, summary = null;
  const clean = (e) => String((e && e.message) || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
  const save = (patch) => { settings = { ...settings, ...patch }; bridge.send('settings:set', patch); paintFace(); };

  /* ---------- tabs ---------- */
  function showTab(name) {
    document.querySelectorAll('nav button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
    document.querySelectorAll('.tab').forEach((s) => s.classList.toggle('on', s.id === name));
    if (name === 'talk') setTimeout(() => $('msg').focus(), 50);
  }
  document.querySelectorAll('nav button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  bridge.on('panel-tab', (t) => { showTab(t); if (t === 'friends') loadFriends(); });

  function paintFace() {
    const c = $('face').getContext('2d');
    A.renderPerson(c, A.makeLook(settings.look), settings.outfit === 'auto' || !settings.outfit ? 'usual' : settings.outfit, { name: 'stand', smile: true }, 0);
    $('title').textContent = settings.name || 'Rafiq';
    document.title = settings.name || 'Rafiq';
  }

  /* ---------- talk ---------- */
  const LOG_KEY = 'rafiq-chat';
  let history = [];
  try { history = JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); } catch {}
  function add(role, text) {
    const d = document.createElement('div');
    d.className = 'msg ' + role; d.dir = 'auto'; d.textContent = text;
    $('log').appendChild(d); $('log').scrollTop = $('log').scrollHeight;
    return d;
  }
  function remember(role, content) {
    history.push({ role, content }); history = history.slice(-30);
    try { localStorage.setItem(LOG_KEY, JSON.stringify(history)); } catch {}
  }
  history.forEach((h) => add(h.role === 'user' ? 'me' : 'her', h.content));
  if (!history.length) add('her', 'Hi! Ask me anything, tell me what you need to do, or just say hi. يلا نحكي');

  let busy = false;
  async function ask(text) {
    if (!text.trim() || busy) return;
    add('me', text);
    if (!linked) {
      const r = 'I can only really chat when I’m connected to your Rafiq account. Sign in on the Account tab (it’s free)!';
      add('her', r); bridge.send('say', r);
      showTab('account'); return;
    }
    busy = true;
    const t = add('her typing', '…');
    try {
      const r = await bridge.invoke('agent:ask', { message: text, history: history.slice(-6) });
      t.remove();
      add('her', r.text);
      (r.notes || []).forEach((n) => add('note', n));
      remember('user', text); remember('assistant', r.text);
      bridge.send('say', r.text);
    } catch (e) {
      t.remove(); add('note', clean(e));
    } finally { busy = false; }
  }
  $('ask').addEventListener('submit', (e) => { e.preventDefault(); const v = $('msg').value; $('msg').value = ''; ask(v); });
  document.querySelectorAll('[data-quick]').forEach((b) => b.addEventListener('click', () => {
    const q = b.dataset.quick;
    if (q === 'focus25') { bridge.send('focus:set', 25); add('note', 'Focus mode: 25 minutes. She’ll stay quiet.'); refreshFocus(); }
    else if (q === 'stopfocus') { bridge.send('focus:set', 0); add('note', 'Focus mode off.'); refreshFocus(); }
    else if (q === 'joke') {
      const [a, b2] = Lines.joke(); add('her', a + '\n' + b2); bridge.send('say', a); setTimeout(() => bridge.send('say', b2), 3500);
    } else if (q === 'next') ask('What should I do next? Give me one tiny first step.');
    else if (q === 'look') {
      add('note', 'She’s taking a peek at your screen…');
      bridge.invoke('screen:look').then((r) => { if (r && r.text) { add('her', r.text); remember('assistant', r.text); } }).catch((e) => add('note', clean(e)));
    }
  }));
  async function refreshFocus() {
    try { const f = await bridge.invoke('focus:get'); $('stopFocus').hidden = !(f.until > Date.now()); } catch {}
  }
  bridge.on('focus', refreshFocus);

  /* ---------- snacks ---------- */
  let eater = 'me';
  const snackBtn = (k, grid, who) => {
    const b = document.createElement('button');
    const c = document.createElement('canvas'); c.width = 12; c.height = 12; c.style.width = c.style.height = '48px';
    Food.draw(c.getContext('2d'), k, 0, 0, 1);
    b.append(c, document.createTextNode(Food.SNACKS[k].name));
    b.addEventListener('click', () => bridge.send('feed', { key: k, who: who || eater }));
    $(grid).appendChild(b);
  };
  Food.keys.forEach((k) => snackBtn(k, 'snackGrid'));
  document.querySelectorAll('#eater button').forEach((b) => b.addEventListener('click', () => {
    eater = b.dataset.who;
    document.querySelectorAll('#eater button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  }));
  function paintPetFoods() {
    const pet = settings.pet ? window.RafiqBuddies.BUDDIES.find((b) => b.id === settings.pet) : null;
    $('petGrid').innerHTML = '';
    $('petFoodTitle').hidden = $('eatPet').hidden = !pet;
    if (!pet) return;
    $('petFoodTitle').textContent = `Treats for ${(settings.buddyNames || {})[pet.id] || pet.name}`;
    $('eatPet').textContent = (settings.buddyNames || {})[pet.id] || pet.name;
    Food.petFoods(pet.kind).forEach((k) => snackBtn(k, 'petGrid', 'pet'));
  }

  /* ---------- look ---------- */
  const OUTFITS = ['auto', ...Object.keys(A.OUTFITS)];
  function paintOutfits() {
    $('outfits').innerHTML = '';
    OUTFITS.forEach((k) => {
      const b = document.createElement('button');
      const c = document.createElement('canvas'); c.width = A.W; c.height = A.H; c.style.width = '72px'; c.style.height = '81px';
      A.renderPerson(c.getContext('2d'), A.makeLook(settings.look), k === 'auto' ? 'usual' : k, { name: k === 'auto' ? 'wave' : 'stand', smile: true }, 0);
      const look = A.makeLook(settings.look);
      const label = k === 'auto' ? 'Automatic' : (look.gender === 'male' && A.OUTFITS[k].male ? A.OUTFITS[k].male.name : A.OUTFITS[k].name);
      b.append(c, document.createTextNode(label));
      b.setAttribute('aria-pressed', String((settings.outfit || 'auto') === k));
      b.title = k === 'auto' ? 'Changes with the time, the weather and Fridays' : label;
      b.addEventListener('click', () => { save({ outfit: k }); paintOutfits(); });
      $('outfits').appendChild(b);
    });
  }
  const fill = (sel, obj) => { sel.innerHTML = ''; Object.keys(obj).forEach((k) => sel.add(new Option(k.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase()), k))); };
  fill($('skin'), A.SKINS); fill($('hair'), A.HAIRS); fill($('eyes'), A.EYES);
  function paintLook() {
    const L = { ...A.DEFAULT_LOOK, ...settings.look };
    $('name').value = settings.name || 'Rafiq';
    ['gender', 'skin', 'hair', 'hairStyle', 'eyes'].forEach((k) => { $(k).value = L[k]; });
    $('hijab').checked = !!L.hijab; $('hijabColor').value = L.hijabColor; $('glasses').checked = !!L.glasses; $('beard').checked = !!L.beard;
    $('scenes').checked = settings.scenes !== false;
    $('movement').value = settings.movement || 'walk'; $('spot').value = settings.spot || 'auto';
    $('climb').checked = settings.climb !== false; $('screenComments').checked = settings.screenComments !== false; $('quietFullscreen').checked = settings.quietFullscreen !== false;
    $('chatty').value = settings.chatty || 'normal'; $('breakEvery').value = String(settings.breakEvery ?? 50);
    $('userGender').value = settings.userGender || ''; $('mode').value = settings.mode || 'auto';
    $('hyperGuard').checked = settings.hyperGuard !== false; $('learnHabits').checked = settings.learnHabits !== false; $('syncHabits').checked = !!settings.syncHabits;
    paintHabits();
  }
  const lookPatch = (k, v) => { save({ look: { ...settings.look, [k]: v } }); paintOutfits(); };
  ['gender', 'skin', 'hair', 'hairStyle', 'eyes'].forEach((k) => $(k).addEventListener('change', () => lookPatch(k, $(k).value)));
  ['hijab', 'glasses', 'beard'].forEach((k) => $(k).addEventListener('change', () => lookPatch(k, $(k).checked)));
  $('hijabColor').addEventListener('change', () => lookPatch('hijabColor', $('hijabColor').value));
  $('name').addEventListener('change', () => save({ name: $('name').value.trim() || 'Rafiq' }));
  $('scenes').addEventListener('change', () => save({ scenes: $('scenes').checked }));
  document.querySelectorAll('[data-scene]').forEach((b) => b.addEventListener('click', () => bridge.send('scene:preview', b.dataset.scene)));
  $('chatty').addEventListener('change', () => save({ chatty: $('chatty').value }));
  $('movement').addEventListener('change', () => save({ movement: $('movement').value }));
  $('spot').addEventListener('change', () => save({ spot: $('spot').value }));
  $('climb').addEventListener('change', () => save({ climb: $('climb').checked }));
  $('screenComments').addEventListener('change', () => save({ screenComments: $('screenComments').checked }));
  $('quietFullscreen').addEventListener('change', () => save({ quietFullscreen: $('quietFullscreen').checked }));
  $('userGender').addEventListener('change', () => save({ userGender: $('userGender').value }));
  $('mode').addEventListener('change', () => save({ mode: $('mode').value }));
  $('hyperGuard').addEventListener('change', () => save({ hyperGuard: $('hyperGuard').checked }));
  $('learnHabits').addEventListener('change', () => save({ learnHabits: $('learnHabits').checked }));
  $('syncHabits').addEventListener('change', () => save({ syncHabits: $('syncHabits').checked }));
  const DAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
  async function paintHabits() {
    try {
      const h = await bridge.invoke('habits:get');
      $('habitInfo').textContent = !h.learn ? 'Off. She isn’t learning anything.'
        : h.slots.length ? 'You usually study: ' + h.slots.map((x) => `${DAYS[x.day]} ${String(x.hour).padStart(2, '0')}:00`).join(', ') + '. She may nudge you then (never in Fun mode).'
        : `Learning (${h.days} day${h.days === 1 ? '' : 's'} so far). After a few focus sessions at the same time, she’ll know your study hours.`;
    } catch {}
  }
  $('eraseHabits').addEventListener('click', async () => {
    if (!confirm('Erase everything she learned about your habits?')) return;
    try { await bridge.invoke('habits:erase'); } catch {}
    paintHabits();
  });
  $('redeem').addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = $('codeIn').value.trim(); if (!code) return;
    $('codeMsg').textContent = 'Checking…';
    try {
      const r = await bridge.invoke('rewards:redeem', code);
      $('codeMsg').textContent = `+${r.amount} Sparks! You have ${r.sparks} now.`; $('codeIn').value = '';
      bridge.send('say', `+${r.amount} Sparks! Yalla!`);
      const a = await bridge.invoke('account:get'); paintAccount(a.account, a.summary);
    } catch (err) { $('codeMsg').textContent = clean(err); }
  });
  $('breakEvery').addEventListener('change', () => save({ breakEvery: Number($('breakEvery').value) }));
  $('photo').addEventListener('change', () => {
    const f = $('photo').files[0]; if (!f) return;
    const img = new Image();
    img.onload = () => { save({ look: A.lookFromPhoto(img, settings.look) }); paintLook(); paintOutfits(); URL.revokeObjectURL(img.src); };
    img.src = URL.createObjectURL(f); // the photo stays on this computer; only two colours are kept
  });

  /* ---------- voice ---------- */
  const VOICES = [
    { id: 'NQyF5U0t336unYhQXcuv', name: 'Mimi', desc: 'Soft, young, Lebanese' },
    { id: '6ZvbKYJmZfL6zVBzLwpV', name: 'Lina', desc: 'Friendly, Jordanian' },
    { id: '80le32Uz2DfWFo4Foz0p', name: 'Nadia', desc: 'Sweet, melodic, Egyptian' },
    { id: 'I3u6waC588j43py1kDN2', name: 'Fatima', desc: 'Expressive, energetic' },
    { id: 'yj98XMKoIiQ9r3DGZiml', name: 'Zain', desc: 'Male, warm, Jordanian', male: true },
    { id: 'e03v4EOdiJx2f7DwQZhQ', name: 'Nizar', desc: 'Male, young, Lebanese', male: true },
    { id: 'tYUrGoiVArPdvYiX83a0', name: 'Masri', desc: 'Male, charismatic, Egyptian', male: true },
    { id: 'YCN2uLvOoKxKJtRmeub3', name: 'Fahad', desc: 'Male, calm, Saudi', male: true },
  ];
  function paintVoice() {
    document.querySelectorAll('input[name=mode]').forEach((r) => { r.checked = r.value === (settings.voiceMode || 'voice'); });
    $('voices').innerHTML = '';
    const boy = settings.look && settings.look.gender === 'male';
    VOICES.slice().sort((a, b) => Number(!!b.male === boy) - Number(!!a.male === boy)).forEach((v) => {
      const row = document.createElement('div'); row.className = 'voice-row';
      const l = document.createElement('label'); l.className = 'check';
      const r = document.createElement('input'); r.type = 'radio'; r.name = 'voiceId'; r.checked = settings.voice === v.id;
      r.addEventListener('change', () => save({ voice: v.id }));
      const s = document.createElement('span'); s.innerHTML = `<b></b><small></small>`; s.querySelector('b').textContent = v.name; s.querySelector('small').textContent = v.desc;
      l.append(r, s);
      const t = document.createElement('button'); t.textContent = 'Test'; t.type = 'button';
      t.addEventListener('click', async () => {
        save({ voice: v.id }); paintVoice();
        if (!linked) { add('note', 'Sign in to hear the natural voice.'); showTab('account'); return; }
        Voice.speak('مرحبا! أنا رفيق. Ready to study?', 'voice', { linked: true, cache: true });
      });
      row.append(l, t); $('voices').appendChild(row);
    });
    $('dialects').innerHTML = '';
    Object.entries(Lines.DIALECTS).forEach(([k, d]) => {
      const l = document.createElement('label'); l.className = 'check';
      const c = document.createElement('input'); c.type = 'checkbox'; c.checked = (settings.dialects || []).includes(k);
      c.addEventListener('change', () => {
        let list = new Set(settings.dialects || []); c.checked ? list.add(k) : list.delete(k);
        if (!list.size) { c.checked = true; list.add(k); } // at least one
        save({ dialects: [...list] });
      });
      l.append(c, document.createTextNode(' ' + d.label)); $('dialects').appendChild(l);
    });
  }
  document.querySelectorAll('input[name=mode]').forEach((r) => r.addEventListener('change', () => {
    save({ voiceMode: r.value });
    if (r.value === 'system') Voice.speak('Hi! This is my Windows voice.', 'system', {});
  }));

  /* ---------- account ---------- */
  let signup = false;
  function paintAccount(acc, sum) {
    linked = !!acc; summary = sum || null;
    $('signedIn').hidden = !linked; $('signedOut').hidden = linked;
    $('status').textContent = linked ? `Connected · ${acc.name || acc.email}` : 'Not connected to your account';
    $('talkHint').textContent = linked ? 'Try: “add study chapter 3 for tomorrow”, “start a 25 minute focus”, or any question.' : 'Sign in on the Account tab to chat with her.';
    if (linked) { $('accEmail').textContent = acc.email; $('accSparks').textContent = sum ? sum.sparks : 0; $('accTasks').textContent = sum ? sum.openCount : 0; }
  }
  $('switchMode').addEventListener('click', () => {
    signup = !signup;
    $('nameRow').hidden = !signup; $('authBtn').textContent = signup ? 'Create account' : 'Sign in';
    $('switchMode').textContent = signup ? 'Already have an account? Sign in' : 'New here? Create an account';
    $('accPass').autocomplete = signup ? 'new-password' : 'current-password';
  });
  $('signedOut').addEventListener('submit', async (e) => {
    e.preventDefault(); $('authErr').textContent = ''; $('authBtn').disabled = true;
    try {
      const r = await bridge.invoke('account:login', { email: $('accEmailIn').value.trim(), password: $('accPass').value, name: $('accName').value.trim(), signup });
      $('accPass').value = '';
      paintAccount(r.account, r.summary); showTab('talk');
    } catch (err) { $('authErr').textContent = clean(err); }
    finally { $('authBtn').disabled = false; }
  });
  $('logout').addEventListener('click', async () => { await bridge.invoke('account:logout'); paintAccount(null); });
  $('openWeb').addEventListener('click', () => bridge.send('open:web'));
  $('openStudy').addEventListener('click', () => bridge.send('open:web', 'study'));
  $('openNotes').addEventListener('click', () => bridge.send('open:web', 'notes'));
  bridge.on('account-changed', async () => { const r = await bridge.invoke('account:get'); paintAccount(r.account, r.summary); });

  /* ---------- weather city ---------- */
  const paintCity = () => { $('cityNow').textContent = (settings.city && settings.city.name) ? settings.city.name + (settings.city.auto ? ' (from your location)' : '') : 'your location'; };
  $('cityChange').addEventListener('click', () => { $('cityBox').hidden = !$('cityBox').hidden; if (!$('cityBox').hidden) $('cityQ').focus(); });
  $('cityForm').addEventListener('submit', async (e) => {
    e.preventDefault(); $('cityResults').textContent = 'Searching…';
    try {
      const list = await bridge.invoke('city:search', $('cityQ').value);
      $('cityResults').innerHTML = '';
      if (!list.length) $('cityResults').textContent = 'No city found. Check the spelling.';
      list.forEach((c) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = c.where ? `${c.name}, ${c.where}` : c.name; b.onclick = async () => { settings.city = await bridge.invoke('city:set', c); paintCity(); $('cityBox').hidden = true; }; $('cityResults').appendChild(b); });
    } catch { $('cityResults').textContent = 'Couldn’t search right now. Check your internet.'; }
  });
  $('cityAuto').addEventListener('click', async () => { try { settings.city = await bridge.invoke('city:set', 'auto'); paintCity(); $('cityBox').hidden = true; } catch { $('cityResults').textContent = 'Couldn’t find your location.'; } });
  paintCity();

  /* ---------- buddies ---------- */
  const Bd = window.RafiqBuddies;
  const ROLE = { cousin: 'Pretend cousin', friend: 'Pretend friend', pet: 'Kitten', 'street dog': 'Street dog', pigeon: 'Pigeon', robot: 'Robot', delivery: 'Brings food' };
  const bname = (b) => (settings.buddyNames || {})[b.id] || b.name;
  const myIds = () => settings.myBuddies || [];
  function buddyCard(b, owned) {
    const card = document.createElement('div'); card.className = 'card';
    const c = document.createElement('canvas'); c.width = A.W; c.height = A.H;
    if (b.kind === 'person') A.renderPerson(c.getContext('2d'), A.makeLook(b.look), b.outfit, { name: 'stand', smile: true }, 0);
    else A.drawAnimal(c.getContext('2d'), b.kind, { frame: 0 }, 0);
    const role = document.createElement('small'); role.textContent = ROLE[b.role] || b.role;
    if (!owned) {
      const name = document.createElement('strong'); name.textContent = b.name;
      const add = document.createElement('button'); add.type = 'button'; add.textContent = 'Add';
      add.addEventListener('click', () => { save({ myBuddies: [...myIds(), b.id] }); paintBuddies(); });
      card.append(c, name, role, add); return card;
    }
    const name = document.createElement('input'); name.value = bname(b); name.maxLength = 16; name.title = 'Click to rename'; name.dir = 'auto';
    name.addEventListener('change', () => { const n = name.value.trim() || b.name; name.value = n; save({ buddyNames: { ...(settings.buddyNames || {}), [b.id]: n } }); paintPets(); });
    const isPet = settings.pet === b.id;
    const call = document.createElement('button'); call.type = 'button';
    call.textContent = isPet ? 'Lives with her' : 'Call over'; call.disabled = isPet;
    call.addEventListener('click', () => { bridge.send('buddy:call', b.id); call.textContent = 'On the way!'; setTimeout(() => (call.textContent = 'Call over'), 2500); });
    const treat = document.createElement('button'); treat.type = 'button'; treat.textContent = isPet ? 'Give a treat' : 'Bring a treat';
    treat.addEventListener('click', () => { if (isPet) bridge.send('feed', { key: '', who: 'pet' }); else bridge.send('buddy:call', { id: b.id, treat: true }); treat.textContent = 'Yum!'; setTimeout(() => (treat.textContent = isPet ? 'Give a treat' : 'Bring a treat'), 2500); });
    const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'link'; rm.textContent = 'Remove';
    rm.addEventListener('click', () => { save({ myBuddies: myIds().filter((x) => x !== b.id), ...(isPet ? { pet: null } : {}) }); paintBuddies(); });
    card.append(c, name, role, call, treat, rm); return card;
  }
  function paintBuddies() {
    const mine = Bd.BUDDIES.filter((b) => myIds().includes(b.id));
    $('bMine').innerHTML = ''; $('bAdd').innerHTML = '';
    mine.forEach((b) => $('bMine').appendChild(buddyCard(b, true)));
    Bd.BUDDIES.filter((b) => !myIds().includes(b.id)).forEach((b) => $('bAdd').appendChild(buddyCard(b, false)));
    $('bEmpty').hidden = mine.length > 0;
    paintPets(); paintPetFoods();
    $('dropIn').checked = settings.buddiesDropIn === true;
  }
  function paintPets() {
    $('petPick').innerHTML = '';
    [{ id: null, name: 'No pet' }, ...Bd.BUDDIES.filter((b) => b.kind !== 'person' && myIds().includes(b.id))].forEach((b) => {
      const btn = document.createElement('button'); btn.type = 'button';
      btn.textContent = b.id ? bname(b) : b.name;
      btn.setAttribute('aria-pressed', String((settings.pet || null) === b.id));
      btn.addEventListener('click', () => { save({ pet: b.id }); paintBuddies(); });
      $('petPick').appendChild(btn);
    });
  }
  $('dropIn').addEventListener('change', () => save({ buddiesDropIn: $('dropIn').checked }));

  /* ---------- friends and visits ---------- */
  const STATUS = { online: 'Online · can visit', focus: 'Focusing · visit later', sleep: 'Sleeping', offline: 'Offline', away: 'Out visiting someone', closed: 'Visits turned off' };
  let fr = null, frTimer = null;
  async function loadFriends() {
    $('friendsOff').hidden = linked; $('friendsOn').hidden = !linked;
    if (!linked) return;
    try { fr = await bridge.invoke('friends:list'); } catch (e) { $('frErr').textContent = clean(e); return; }
    $('frErr').textContent = '';
    $('myCode').textContent = fr.code; $('frSparks').textContent = fr.sparks; $('frLeft').textContent = fr.visitsLeft;
    $('frRule').textContent = `A visit costs ${fr.cost} Sparks. Your friend gets a ${fr.gift} Sparks gift.`;
    $('allowVisits').checked = fr.allowVisits;
    $('requests').innerHTML = '';
    fr.incoming.forEach((p) => {
      const d = document.createElement('div'); d.className = 'req';
      const n = document.createElement('span'); n.textContent = `${p.name} wants to be friends`;
      const ok = document.createElement('button'); ok.className = 'primary'; ok.textContent = 'Accept';
      const no = document.createElement('button'); no.textContent = 'Decline';
      ok.onclick = async () => { await bridge.invoke('friends:accept', p.id).catch((e) => ($('frErr').textContent = clean(e))); loadFriends(); };
      no.onclick = async () => { await bridge.invoke('friends:decline', p.id).catch(() => {}); loadFriends(); };
      d.append(n, ok, no); $('requests').appendChild(d);
    });
    fr.outgoing.forEach((p) => { const d = document.createElement('div'); d.className = 'req'; d.textContent = `Waiting for ${p.name} to accept`; $('requests').appendChild(d); });
    $('friendList').innerHTML = '';
    if (!fr.friends.length) { const p = document.createElement('p'); p.className = 'hint'; p.textContent = 'No friends yet. Share your code, or add theirs above.'; $('friendList').appendChild(p); }
    fr.friends.forEach((f) => {
      const row = document.createElement('div'); row.className = 'friend';
      const dot = document.createElement('span'); dot.className = 'dot ' + f.status;
      const meta = document.createElement('div'); meta.className = 'meta';
      const b = document.createElement('b'); b.textContent = f.name;
      const sm = document.createElement('small'); sm.textContent = `${f.companion} · ${STATUS[f.status] || f.status}`;
      meta.append(b, sm);
      const go = document.createElement('button'); go.className = 'primary'; go.textContent = `Visit · ${fr.cost} ✦`;
      const why = f.status !== 'online' ? STATUS[f.status] : fr.visitsLeft < 1 ? 'No visits left today' : fr.sparks < fr.cost ? `You need ${fr.cost} Sparks` : f.visitedToday >= 2 ? 'Visited twice today' : '';
      go.disabled = !!why; go.title = why || `Send ${settings.name} to ${f.name}’s desktop`;
      go.onclick = async () => {
        go.disabled = true; $('frErr').textContent = '';
        try {
          const r = await bridge.invoke('visit:go', { to: f.id, message: $('visitMsg').value });
          $('visitMsg').value = '';
          add('note', `${settings.name} went to visit ${r.to} (−${fr.cost} Sparks, they got +${fr.gift}).`);
        } catch (e) { $('frErr').textContent = clean(e); }
        loadFriends();
      };
      const x = document.createElement('button'); x.className = 'x'; x.textContent = '✕'; x.title = 'Remove friend';
      x.onclick = async () => { if (confirm(`Remove ${f.name} from your friends?`)) { await bridge.invoke('friends:remove', f.id).catch(() => {}); loadFriends(); } };
      const rep = document.createElement('button'); rep.className = 'link report'; rep.textContent = 'Report'; rep.title = `Report ${f.name}`;
      rep.onclick = async () => {
        if (!confirm(`Report ${f.name} for inappropriate, 18+ or hurtful behaviour?\n\nThey will be blocked right away: removed from your friends, no visits, and they can’t add you again. The report goes to the Rafiq team.`)) return;
        try { await bridge.invoke('friends:report', { id: f.id, reason: 'inappropriate' }); add('note', `Thanks for telling us. ${f.name} is blocked.`); } catch (e) { $('frErr').textContent = clean(e); }
        loadFriends();
      };
      row.append(dot, meta, go, x, rep); $('friendList').appendChild(row);
    });
  }
  $('addFriend').addEventListener('submit', async (e) => {
    e.preventDefault(); $('frErr').textContent = '';
    try {
      const r = await bridge.invoke('friends:add', $('friendCode').value);
      $('friendCode').value = '';
      $('frErr').textContent = r.status === 'accepted' ? `You and ${r.name} are friends now!` : `Request sent to ${r.name}. They need to accept.`;
      loadFriends();
    } catch (err) { $('frErr').textContent = clean(err); }
  });
  $('copyCode').addEventListener('click', () => { navigator.clipboard.writeText($('myCode').textContent).then(() => { $('copyCode').textContent = 'Copied!'; setTimeout(() => ($('copyCode').textContent = 'Copy'), 1500); }); });
  $('allowVisits').addEventListener('change', () => save({ allowVisits: $('allowVisits').checked }));
  document.querySelector('nav button[data-tab=friends]').addEventListener('click', () => {
    loadFriends(); clearInterval(frTimer);
    frTimer = setInterval(() => { if ($('friends').classList.contains('on')) loadFriends(); else clearInterval(frTimer); }, 30000);
  });

  /* ---------- boot ---------- */
  (async () => {
    settings = await bridge.invoke('settings:get');
    bridge.on('settings', (s) => { settings = s; paintFace(); paintOutfits(); paintCity(); paintVoice(); });
    const r = await bridge.invoke('account:get');
    paintAccount(r.account, r.summary);
    paintFace(); paintOutfits(); paintLook(); paintVoice(); paintBuddies(); paintCity(); refreshFocus();
    const first = new URLSearchParams(location.search).get('tab') || 'talk';
    showTab(first); if (first === 'friends') loadFriends();
  })();
})();
