/* screenwatch.js (main process): runs winwatch.exe, turns "which window is in front" into a
   simple category (study, video, social…) plus the window's position. Titles never leave this
   computer: the overlay only receives the category, a short app label and the window box. */
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

// first match wins; checked against "process title" in lower case
const RULES = [
  ['own', /^(rafiq|rafiqi|electron)\b/],
  ['lecture', /(lecture|tutorial|course|lesson|explained|crash course|khan academy|محاضرة|شرح|درس|كورس)/],
  ['lms', /(moodle|canvas|blackboard|google classroom|classroom\.google|coursera|udemy|edx|duolingo|quizlet|brightspace|e-learning|elearning)/],
  ['ai', /(chatgpt|claude|gemini|copilot|perplexity)/],
  ['video', /(youtube|netflix|shahid|disney\+|prime video|twitch|osn|vlc|watch it|watchit|anime)/],
  ['social', /(tiktok|instagram|facebook|twitter|\bx\.com|snapchat|reddit|pinterest|threads)/],
  ['chat', /(whatsapp|telegram|discord|messenger|signal|slack)/],
  ['meet', /(zoom|teams|google meet|meet\.google|webex)/],
  ['slides', /(powerpnt|powerpoint|google slides|keynote|canva)/],
  ['sheets', /(excel|google sheets|numbers)/],
  ['docs', /(winword|\bword\b|google docs|notion|onenote|obsidian|overleaf|grammarly)/],
  ['pdf', /(\.pdf|acrobat|acrord32|foxit|sumatra)/],
  ['code', /(^code |visual studio|pycharm|intellij|webstorm|android studio|github|stack overflow|jupyter|colab|matlab|rstudio|spss)/],
  ['music', /(spotify|anghami|apple music|soundcloud|deezer)/],
  ['game', /(steam|epicgames|minecraft|roblox|valorant|league of legends|fortnite|genshin|riot)/],
  ['shopping', /(amazon|shein|noon\.com|temu|aliexpress|ebay|trendyol)/],
  ['mail', /(outlook|gmail|thunderbird|mail)/],
  ['files', /^explorer /],
];
const LABEL = { video: 'videos', social: 'social media', chat: 'chats', game: 'a game', music: 'music', shopping: 'shopping', lecture: 'a lecture', lms: 'your course', docs: 'writing', slides: 'slides', sheets: 'a spreadsheet', pdf: 'reading', code: 'code', ai: 'an AI chat', meet: 'a call', mail: 'email', files: 'files' };

function categorize(proc, title) {
  const s = `${proc} ${title}`.toLowerCase();
  if (RULES[0][1].test(s)) return 'own';
  if (!String(title).trim()) return 'other'; // desktop, taskbar, start menu
  for (const [cat, re] of RULES) if (re.test(s)) return cat;
  return 'other';
}

function start({ resourcesPath, isPackaged, appDir, screen, getOverlayBounds, onChange }) {
  if (process.platform !== 'win32') return () => {};
  const exe = isPackaged ? path.join(resourcesPath, 'bin', 'winwatch.exe') : path.join(appDir, 'bin', 'winwatch.exe');
  if (!fs.existsSync(exe)) return () => {};
  let child = null, stopped = false, buf = '';
  const run = () => {
    if (stopped) return;
    child = spawn(exe, [String(process.pid)], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).replace(/\r$/, ''); buf = buf.slice(i + 1);
        const [proc, title, l, t, r, b, max, min, full] = line.split('\t');
        if (proc === undefined) continue;
        const cat = categorize(proc, title || '');
        let rect = null;
        try {
          const dip = screen.screenToDipRect(null, { x: +l, y: +t, width: +r - +l, height: +b - +t });
          const o = getOverlayBounds();
          if (o) rect = { x: dip.x - o.x, y: dip.y - o.y, w: dip.width, h: dip.height };
        } catch {}
        onChange({ cat, label: LABEL[cat] || '', rect, maximized: max === '1', minimized: min === '1', fullscreen: full === '1' });
      }
    });
    child.on('exit', () => { child = null; if (!stopped) setTimeout(run, 5000); }); // restart if it ever stops
  };
  run();
  return () => { stopped = true; try { child && child.kill(); } catch {} };
}

module.exports = { start, categorize };
