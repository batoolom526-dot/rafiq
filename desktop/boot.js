/* boot.js: loads the newest code. An update installed in userData/code wins if its version is
   higher than the built-in one; if it fails to start, the built-in version runs instead. */
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const builtIn = require('./package.json');
const newer = (a, b) => {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
};

let loaded = false;
// Microsoft Store builds never load code from outside the package (Store policy); the Store updates them.
try {
  if (process.windowsStore) throw new Error('store build');
  const dir = path.join(app.getPath('userData'), 'code');
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  if (pkg.name === builtIn.name && newer(pkg.version, builtIn.version) && fs.existsSync(path.join(dir, 'main.js'))) {
    require(path.join(dir, 'main.js'));
    loaded = true;
  }
} catch {
  loaded = false; // no update installed, or it failed: fall back below
}
if (!loaded) require('./main.js');
