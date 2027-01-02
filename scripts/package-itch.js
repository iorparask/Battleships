'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const STAGE = path.join(DIST, 'itch-stage');
const ZIP_OUT = path.join(DIST, 'battleships-itch.zip');

const FILES = ['index.html', 'salvo.html', 'manifest.json', 'sw.js', 'CREDITS.md', 'LICENSE'];
const DIRS = ['css', 'js', 'icons', 'assets'];

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      if (entry === 'og-preview.png') continue; // keep itch upload lean
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

fs.rmSync(STAGE, { recursive: true, force: true });
fs.mkdirSync(STAGE, { recursive: true });
if (fs.existsSync(ZIP_OUT)) fs.rmSync(ZIP_OUT, { force: true });

for (const file of FILES) {
  if (fs.existsSync(path.join(ROOT, file))) {
    copyRecursive(path.join(ROOT, file), path.join(STAGE, file));
  }
}
for (const dir of DIRS) {
  copyRecursive(path.join(ROOT, dir), path.join(STAGE, dir));
}

if (process.platform === 'win32') {
  execFileSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      `Compress-Archive -Path '${STAGE}\\*' -DestinationPath '${ZIP_OUT}' -Force`
    ],
    { stdio: 'inherit' }
  );
} else {
  execFileSync('zip', ['-r', ZIP_OUT, '.'], { cwd: STAGE, stdio: 'inherit' });
}

fs.rmSync(STAGE, { recursive: true, force: true });
const bytes = fs.statSync(ZIP_OUT).size;
console.log(`Built itch.io HTML5 package: ${ZIP_OUT} (${(bytes / 1024 / 1024).toFixed(2)} MB)`);
