// Stamps the Balaji logo (build/icon.ico) onto the built app exe.
//
// Why this exists: electron-builder normally embeds the icon via rcedit during
// packaging, but that step is wired to its winCodeSign cache, which fails to
// extract on this machine (creating the macOS symlinks inside it needs a
// privilege Windows withholds without Developer Mode/admin). So packaging runs
// with signAndEditExecutable:false, and we run rcedit by hand here on the
// unpacked exe BEFORE the installer/portable are built from it.
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const rcedit = path.join(__dirname, 'build', 'rcedit-x64.exe');
const icon = path.join(__dirname, 'build', 'icon.ico');

for (const [label, p] of [['rcedit', rcedit], ['icon', icon]]) {
  if (!fs.existsSync(p)) {
    console.error(`stamp-icon: ${label} not found at ${p}`);
    process.exit(1);
  }
}

// Stamp every unpacked arch dir that exists (x64 → win-unpacked, 32-bit →
// win-ia32-unpacked). rcedit-x64 runs on this build machine but can edit the
// resources of both 32-bit and 64-bit target exes.
const unpackedDirs = ['win-unpacked', 'win-ia32-unpacked']
  .map((d) => path.join(__dirname, 'release', d, 'Typing Exam.exe'))
  .filter((p) => fs.existsSync(p));

if (unpackedDirs.length === 0) {
  console.error('stamp-icon: no unpacked app exe found under release/ — run pack:dir first');
  process.exit(1);
}

for (const exe of unpackedDirs) {
  execFileSync(rcedit, [exe, '--set-icon', icon], { stdio: 'inherit' });
  console.log('stamp-icon: Balaji logo applied to', exe);
}
