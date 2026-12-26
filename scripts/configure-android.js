'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ANDROID_DIR = path.join(ROOT, 'android');

if (!fs.existsSync(ANDROID_DIR)) {
  console.error('android/ directory not found. Run `npx cap add android` first.');
  process.exit(1);
}

// 1. Lock MainActivity orientation to portrait in AndroidManifest.xml
const manifestPath = path.join(ANDROID_DIR, 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  if (!manifest.includes('android:screenOrientation=')) {
    manifest = manifest.replace(
      /(<activity\b[^>]*android:name="[^"]*MainActivity")/,
      '$1\n            android:screenOrientation="portrait"'
    );
    fs.writeFileSync(manifestPath, manifest, 'utf8');
    console.log('Configured portrait screenOrientation in AndroidManifest.xml');
  }
}

// 2. Keep screen awake & enable immersive fullscreen in MainActivity.java for tabletop play
const mainActivityPath = path.join(
  ANDROID_DIR,
  'app',
  'src',
  'main',
  'java',
  'com',
  'iorparask',
  'battleships',
  'MainActivity.java'
);
if (fs.existsSync(mainActivityPath)) {
  const customMainActivity = `package com.iorparask.battleships;

import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideSystemUI();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            hideSystemUI();
        }
    }

    private void hideSystemUI() {
        View decorView = getWindow().getDecorView();
        decorView.setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN
        );
    }
}
`;
  fs.writeFileSync(mainActivityPath, customMainActivity, 'utf8');
  console.log('Updated MainActivity.java with keep-screen-on & immersive fullscreen.');
}

// 3. Copy generated naval launcher icons into Android mipmap folders
const icon512 = path.join(ROOT, 'icons', 'icon-512.png');
const icon192 = path.join(ROOT, 'icons', 'icon-192.png');
const resDir = path.join(ANDROID_DIR, 'app', 'src', 'main', 'res');
const mipmapFolders = [
  { name: 'mipmap-mdpi', src: icon192 },
  { name: 'mipmap-hdpi', src: icon192 },
  { name: 'mipmap-xhdpi', src: icon192 },
  { name: 'mipmap-xxhdpi', src: icon512 },
  { name: 'mipmap-xxxhdpi', src: icon512 }
];
for (const m of mipmapFolders) {
  const dir = path.join(resDir, m.name);
  if (fs.existsSync(dir) && fs.existsSync(m.src)) {
    for (const fname of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
      const target = path.join(dir, fname);
      if (fs.existsSync(target)) {
        fs.copyFileSync(m.src, target);
      }
    }
  }
}
console.log('Configured Android launcher icons.');
