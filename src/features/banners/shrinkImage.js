// Keeps banner uploads small (quick home page, within the server's upload limit):
// a large picture is scaled to at most 1920px wide and saved as JPEG.
const SMALL = 900 * 1024;

export async function shrinkImage(file) {
  if (!/\.(jpe?g|png|webp)$/i.test(file.name)) throw new Error('The picture must be a JPG, PNG or WEBP image.');
  if (file.size <= SMALL) return file;
  const image = await createImageBitmap(file).catch(() => { throw new Error('This picture could not be read.'); });
  const scale = Math.min(1, 1920 / image.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.88, 0.75, 0.6]) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= SMALL) return new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' });
  }
  throw new Error('This picture is too large. Please use one under 900 KB.');
}
