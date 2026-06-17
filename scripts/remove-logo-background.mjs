import sharp from "sharp";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const inputPath = path.join(__dirname, "..", "src", "assets", "info-job-service-logo.png");

const { data, info } = await sharp(inputPath)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });

const pixels = Buffer.from(data);

for (let i = 0; i < pixels.length; i += 4) {
  const r = pixels[i];
  const g = pixels[i + 1];
  const b = pixels[i + 2];
  const brightness = (r + g + b) / 3;

  if (brightness >= 248) {
    pixels[i + 3] = 0;
  } else if (brightness >= 230) {
    pixels[i + 3] = Math.round(((248 - brightness) / 18) * 255);
  }
}

await sharp(pixels, {
  raw: { width: info.width, height: info.height, channels: 4 },
})
  .png({ compressionLevel: 9 })
  .toFile(inputPath);

console.log(`Transparent logo saved: ${inputPath} (${info.width}x${info.height})`);
