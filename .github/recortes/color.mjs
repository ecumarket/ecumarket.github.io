// Color de la ropa en los recortes (3-dic, elegido por Dilan en la galería: D para blancas, H para color).
// La foto tiene más luz por un lado y, con bombilla, un tinte amarillo: se mira la "luz suave" de la prenda
// (un desenfoque grande dentro de la prenda) y se iguala:
//  - blancas, grises y negras: luz y color parejos en toda la prenda (D) y luego se aclara un poco;
//  - de un solo color: un solo tono, el de la zona que no tiñe la bombilla; si es un tono frío desvaído
//    (P6-05 celeste) con más color (H). Se conservan pliegues y textura;
//  - de varios colores o con estampados oscuros: solo se iguala un poco la luz.
// Solo la ropa: el calzado se deja tal cual. La ficha de la web sigue enseñando la foto original con su fondo.
// Uso: node color.mjs <carpeta recortes>      (corrige lo que aún no está corregido; color.json lleva la cuenta)
//      node color.mjs <entrada.webp> <salida.png>   (prueba con una sola imagen)
import sharp from 'sharp'; import fs from 'fs';

const luma = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
const tono = (r, g, b) => { const M = Math.max(r, g, b), m = Math.min(r, g, b); if (M - m < 6) return -1; const h = M === r ? 60 * (((g - b) / (M - m)) % 6) : M === g ? 60 * ((b - r) / (M - m) + 2) : 60 * ((r - g) / (M - m) + 4); return (h + 360) % 360; };

// desenfoque de caja (3 pasadas ≈ gaussiano de desviación s), con alfa premultiplicado y fuera = transparente
function desenfocar(P, w, h, s) {
  const r = Math.max(1, Math.round(Math.sqrt(4 * s * s + 1) / 2)), t = new Float32Array(P.length);
  const pasa = (src, dst, horiz) => {
    const n = horiz ? w : h, m = horiz ? h : w;
    for (let a = 0; a < m; a++) for (let c = 0; c < 4; c++) {
      const idx = i => 4 * (horiz ? a * w + i : i * w + a) + c; let acc = 0;
      for (let i = 0; i <= Math.min(r, n - 1); i++) acc += src[idx(i)];
      for (let i = 0; i < n; i++) { dst[idx(i)] = acc / (2 * r + 1); if (i + r + 1 < n) acc += src[idx(i + r + 1)]; if (i - r >= 0) acc -= src[idx(i - r)]; }
    }
  };
  for (let k = 0; k < 3; k++) { pasa(P, t, true); pasa(t, P, false); }
}

export function corregir(q, W, H) {
  const k = Math.min(1, 220 / Math.max(W, H)), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
  // pequeña (media por zonas), sin las partes muy oscuras (letras, estampados): así no salen halos
  const sm = new Float32Array(w * h * 4), cnt = new Float32Array(w * h);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = 4 * (y * W + x), j = Math.min(h - 1, Math.floor(y * k)) * w + Math.min(w - 1, Math.floor(x * k)); for (let c = 0; c < 4; c++) sm[4 * j + c] += q[i + c]; cnt[j]++; }
  const lv = []; for (let j = 0; j < w * h; j++) { for (let c = 0; c < 4; c++) sm[4 * j + c] /= cnt[j] || 1; if (sm[4 * j + 3] > 200) lv.push(luma(sm[4 * j], sm[4 * j + 1], sm[4 * j + 2])); }
  lv.sort((a, b) => a - b); const lmed = lv[Math.floor(lv.length / 2)] || 128;
  const P = new Float32Array(w * h * 4);
  for (let j = 0; j < w * h; j++) { const a = luma(sm[4 * j], sm[4 * j + 1], sm[4 * j + 2]) < lmed * 0.45 ? 0 : sm[4 * j + 3] / 255; for (let c = 0; c < 3; c++) P[4 * j + c] = sm[4 * j + c] * a; P[4 * j + 3] = a; }
  desenfocar(P, w, h, Math.max(2, Math.round(Math.max(w, h) * 0.09)));
  // luz suave a tamaño real (bilineal)
  const B = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const fx = Math.min(w - 1, Math.max(0, (x + 0.5) * k - 0.5)), fy = Math.min(h - 1, Math.max(0, (y + 0.5) * k - 0.5)), x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), ax = fx - x0, ay = fy - y0;
    const v = c => { const g = (xx, yy) => P[4 * (yy * w + xx) + c]; return (g(x0, y0) * (1 - ax) + g(x1, y0) * ax) * (1 - ay) + (g(x0, y1) * (1 - ax) + g(x1, y1) * ax) * ay; };
    const a = v(3), o = 3 * (y * W + x); for (let c = 0; c < 3; c++) B[o + c] = a > 0.001 ? Math.min(255, v(c) / a) : 0;
  }
  const S = [], ls = [];
  for (let i = 0, n = 0; i < q.length; i += 64, n = i / 4) if (q[i + 3] > 200) { const o = 3 * n, r = B[o], g = B[o + 1], b = B[o + 2], M = Math.max(r, g, b), m = Math.min(r, g, b); S.push([M ? (M - m) / M : 0, r, g, b, tono(r, g, b)]); ls.push(luma(r, g, b)); }
  if (S.length < 50) return 'nada';
  ls.sort((a, b) => a - b); const T90 = ls[Math.floor(ls.length * 0.9)], T75 = ls[Math.floor(ls.length * 0.75)];
  const satMedia = S.reduce((a, z) => a + z[0], 0) / S.length;
  const tinte = z => z[4] >= 20 && z[4] <= 80 && z[0] < 0.2;   // amarillo de bombilla: tono cálido y poco color
  const col = S.filter(z => z[0] >= 0.06 && z[4] >= 0 && !tinte(z)), colFr = col.length / Math.max(1, S.length - S.filter(tinte).length);
  const media = [1, 2, 3].map(c => S.reduce((a, z) => a + z[c], 0) / S.length);
  const oscuras = ls.filter(l => l < T90 * 0.5).length / ls.length;
  let modo = satMedia < 0.04 || colFr < 0.3 ? 'blanca' : 'varios', ref = null, tope = 1.6;
  if (modo === 'blanca') {   // D: luz y color parejos; si es de un tono muy pálido, lo conserva a medias
    const Lm = luma(...media); ref = media.map(v => (Lm + (v - Lm) * 0.5) * T90 / Lm);
    if (oscuras > 0.12) modo = 'varios';
  } else if (oscuras <= 0.12) {
    const bins = new Array(12).fill(0); col.forEach(z => bins[Math.round(z[4] / 30) % 12]++);
    const cen = bins.indexOf(Math.max(...bins)) * 30, dist = z => { const d = Math.abs(z[4] - cen) % 360; return Math.min(d, 360 - d); };
    const mios = col.filter(z => dist(z) <= 35);
    if (mios.length >= col.length * 0.75) {
      modo = 'color'; const satM = mios.reduce((a, z) => a + z[0], 0) / mios.length, desvaida = satM < 0.15 && cen >= 150 && cen <= 270;
      mios.sort((a, b) => b[0] - a[0]); const tp = desvaida ? mios.slice(0, Math.max(1, Math.floor(mios.length * 0.3))) : mios;
      ref = [1, 2, 3].map(c => tp.reduce((a, z) => a + z[c], 0) / tp.length);
      if (desvaida) {   // H: tono frío que la foto deja desvaído: más color, sin pasarse
        const Mr = Math.max(...ref), mr = Math.min(...ref), sr = Mr ? (Mr - mr) / Mr : 0, kk = Math.max(1, Math.min(2.6, 0.32 / Math.max(0.01, sr)));
        const Lr = luma(...ref); ref = ref.map(v => Math.max(1, Lr + (v - Lr) * kk)); tope = 2.4;
      }
      const L2 = luma(...ref); ref = ref.map(v => v * T75 / L2);
    }
  }
  for (let p = 0, n = 0; p < q.length; p += 4, n++) {
    if (!q[p + 3]) continue; const o = 3 * n;
    if (modo === 'varios') { const mm = Math.max(0.8, Math.min(1.35, Math.pow(T90 / Math.max(20, luma(B[o], B[o + 1], B[o + 2])), 0.7))); for (let c = 0; c < 3; c++) q[p + c] = Math.min(255, q[p + c] * mm); }
    else for (let c = 0; c < 3; c++) q[p + c] = Math.min(255, q[p + c] * Math.max(0.6, Math.min(tope, ref[c] / Math.max(20, B[o + c]))));   // con tope: lo oscuro de verdad no se vuelve gris
  }
  if (modo !== 'color') {   // exposición: las blancas que salen grises, cerca del blanco; las grises de verdad, poco
    const mx = []; for (let j = 0; j < q.length; j += 64) if (q[j + 3] > 200) mx.push(Math.max(q[j], q[j + 1], q[j + 2])); mx.sort((a, b) => a - b);
    const c95 = mx[Math.floor(mx.length * 0.95)] || 230;
    const g = c95 > 180 ? Math.max(1, Math.min(1.45, 246 / c95)) : c95 > 150 ? Math.max(1, Math.min(1.1, 246 / c95)) : Math.max(1, Math.min(1.08, 200 / c95)), gam = c95 > 180 ? 0.86 : 1;
    if (g > 1.01 || gam < 1) { const lut = []; for (let u = 0; u < 256; u++) lut[u] = Math.round(255 * Math.pow(Math.min(1, u * g / 255), gam)); for (let z = 0; z < q.length; z += 4) { q[z] = lut[q[z]]; q[z + 1] = lut[q[z + 1]]; q[z + 2] = lut[q[z + 2]]; } }
  }
  return modo;
}

async function corregirArchivo(ent) {
  const { data, info } = await sharp(fs.readFileSync(ent)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const modo = corregir(data, info.width, info.height);
  return { modo, img: sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }) };
}

const [, , A, B2] = process.argv;
if (B2) { const r = await corregirArchivo(A); await r.img.png().toFile(B2); console.log(r.modo); }
else if (A) {
  const CATALOGO = 'https://script.google.com/macros/s/AKfycbynX0uyyQP_IRfgeq2PDNimsdVhW-XDuew0iCyHbbAQEdwbvOJdPtTXObQja99QAfIvLw/exec?formato=json';
  const r = await fetch(CATALOGO, { redirect: 'follow' }); if (!r.ok) throw new Error('catálogo: ' + r.status);
  const j = await r.json(); if (!Array.isArray(j.calzado)) throw new Error('el catálogo aún no dice qué es calzado');
  const calzado = new Set(j.calzado), L = JSON.parse(fs.readFileSync(A + '/lista.json', 'utf8'));
  let C = {}; try { C = JSON.parse(fs.readFileSync(A + '/color.json', 'utf8')); } catch (e) { }
  let n = 0;
  for (const id of Object.keys(L)) {
    if (C[id] === L[id] || calzado.has(id) || !(j.recortar || []).includes(id) || !fs.existsSync(A + '/' + id + '.webp')) continue;
    const x = await corregirArchivo(A + '/' + id + '.webp');
    fs.writeFileSync(A + '/' + id + '.webp', await x.img.webp({ quality: 84, alphaQuality: 92 }).toBuffer());
    L[id] = Date.now().toString(36) + n; C[id] = L[id]; n++; console.log(id, x.modo);
  }
  fs.writeFileSync(A + '/lista.json', JSON.stringify(L)); fs.writeFileSync(A + '/color.json', JSON.stringify(C));
  console.log(n + ' recortes de ropa corregidos');
}
