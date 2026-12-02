// Recorta el fondo de las fotos: node cortar.mjs <entrada> <salida>. Deja PNG con transparencia, ajustado a la prenda.
import sharp from 'sharp'; import fs from 'fs'; import { AutoModel, AutoProcessor, RawImage } from '@huggingface/transformers';
const [, , EN, SA] = process.argv; fs.mkdirSync(SA, { recursive: true });
const id = 'onnx-community/BiRefNet_lite-ONNX';
const model = await AutoModel.from_pretrained(id, { dtype: 'fp32' }), proc = await AutoProcessor.from_pretrained(id);
console.log('modelo listo');
for (const f of fs.readdirSync(EN).filter(x => /\.jpg$/.test(x))) {
  const out = SA + '/' + f.replace('.jpg', '.png'); if (fs.existsSync(out)) continue;
  const t0 = Date.now(), im = await RawImage.read(EN + '/' + f);
  const { pixel_values } = await proc(im), r = await model({ input_image: pixel_values });
  const mask = await RawImage.fromTensor(r.output_image[0].sigmoid().mul(255).to('uint8')).resize(im.width, im.height);
  const W = im.width, H = im.height, ch = im.channels, px = Buffer.alloc(W * H * 4); let a = W, b = H, c = 0, d = 0, n = 0;
  for (let i = 0; i < W * H; i++) {
    let m = mask.data[i]; m = m < 20 ? 0 : m > 235 ? 255 : m;
    px[i * 4] = im.data[i * ch]; px[i * 4 + 1] = im.data[i * ch + 1]; px[i * 4 + 2] = im.data[i * ch + 2]; px[i * 4 + 3] = m;
    if (m > 60) { n++; const x = i % W, y = (i / W) | 0; if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; }
  }
  if (!n) { console.log('VACIO', f); continue; }
  await sharp(px, { raw: { width: W, height: H, channels: 4 } }).extract({ left: a, top: b, width: c - a + 1, height: d - b + 1 }).png().toFile(out);
  console.log(f, Math.round(n / W / H * 100) + '%', Date.now() - t0 + 'ms');
}
