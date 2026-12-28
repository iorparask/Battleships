'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'www');

const FILES = ['index.html', 'salvo.html', 'manifest.json', 'sw.js'];
const DIRS = ['css', 'js', 'icons', 'assets'];

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

for (const file of FILES) {
  copyRecursive(path.join(ROOT, file), path.join(OUT, file));
}
for (const dir of DIRS) {
  copyRecursive(path.join(ROOT, dir), path.join(OUT, dir));
}

console.log('Synced web assets into www/ for Capacitor Android packaging.');
