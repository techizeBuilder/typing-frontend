// Generates build/icon.ico (multi-resolution) from the Balaji college logo so the
// packaged desktop app, its installer and shortcuts all use the logo as their icon.
// Run: node make-icon.cjs
const fs = require('fs');
const path = require('path');
const Jimp = require('jimp');
const pngToIco = require('png-to-ico');

const SRC = path.join(__dirname, 'frontend', 'public', 'balaji logo.jpeg');
const OUT_DIR = path.join(__dirname, 'build');
const OUT = path.join(OUT_DIR, 'icon.ico');
const SIZES = [256, 128, 64, 48, 32, 16];

(async () => {
  const src = await Jimp.read(SRC);
  const buffers = [];
  for (const size of SIZES) {
    // The logo is square (1500x1500); contain onto a white square keeps it crisp
    // and avoids cropping if a non-square logo is ever swapped in.
    const canvas = new Jimp(size, size, 0xffffffff);
    const scaled = src.clone().contain(size, size);
    canvas.composite(scaled, 0, 0);
    buffers.push(await canvas.getBufferAsync(Jimp.MIME_PNG));
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT, await pngToIco(buffers));
  console.log('Wrote', OUT, fs.statSync(OUT).size, 'bytes');
})().catch((err) => { console.error(err); process.exit(1); });
