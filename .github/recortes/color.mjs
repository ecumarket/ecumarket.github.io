// Color de la ropa en los recortes (3-dic, elegido por Dilan en la galería: D para blancas, H para color).
// La foto tiene más luz por un lado y, con bombilla, un tinte amarillo: se mira la "luz suave" de la prenda
// (un desenfoque grande dentro de la prenda) y se iguala:
//  - blancas, grises y negras: luz y color parejos en toda la prenda (D) y luego se aclara un poco;
//  - de un solo color: un solo tono, el de la zona que no tiñe la bombilla; si es un tono frío desvaído
//    (P6-05 celeste) con más color (H). Se conservan pliegues y textura;
//  - de varios colores o con estampados oscuros: solo se iguala un poco la luz.
// Solo la ropa: el calzado se deja tal cual. La ficha de la web sigue enseñando la foto original con su fondo.
// Si la hoja dice el color real (columna COLOR de PRENDAS), no se adivina: la prenda se lleva a ese color
// (blanco puro, gris, negro, o el tono de la tabla COLORES) conservando la luz de pliegues y textura. Con COLOR,
// también se corrige el calzado (P7-03, zapato blanco con luz amarilla).
// El recorte sin tocar se guarda en recortes/crudo/ para poder rehacerlo si cambia el color.
// Uso: node color.mjs <carpeta recortes>      (corrige lo pendiente; color.json lleva la cuenta)
//      node color.mjs <entrada.webp> <salida.png> [color]   (prueba con una sola imagen)
//      node color.mjs --pendientes <carpeta recortes>        (solo dice cuántas hay pendientes; sin sharp)
import fs from 'fs';
const sharp = process.argv[2] === '--pendientes' ? null : (await import('sharp')).default;

// color real -> tono (con luz de prenda clara); los neutros van aparte. "Celeste" es el que se eligió para P6-05 (H).
export const COLORES = { 'celeste': [146, 157, 195], 'azul': [72, 104, 172], 'azul marino': [42, 52, 84], 'beige': [205, 185, 156], 'crema': [236, 226, 206],
  'marrón': [122, 86, 60], 'camel': [190, 145, 100], 'rosa': [226, 170, 176], 'rojo': [182, 42, 48], 'burdeos': [112, 36, 48], 'verde': [80, 132, 92],
  'verde oliva': [112, 112, 72], 'amarillo': [226, 190, 62], 'naranja': [222, 122, 52], 'morado': [122, 82, 142], 'lila': [182, 162, 212] };
export const NEUTROS = ['blanco', 'gris', 'negro'];
export const normaColor = c => String(c || '').trim().toLowerCase().replace(/marron/, 'marrón');

export const VERSION = 2;   // súbela al cambiar cómo se corrige: la web rehace todos los recortes
const SOMBRA = 0.35;   // parte de la luz de la foto que se conserva con un tono exacto (0 = plano, 1 = sin igualar)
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

/** Prenda lisa sin COLOR en la hoja (3-dic, Dilan: «las de un solo color, que se vean de un solo color aunque cambie la luz»):
 *  negra, gris o blanca si apenas tiene color; si casi toda es de un mismo tono, ese tono medido en lo bien iluminado;
 *  con rayas, estampados o varios colores, '' (no se toca). */
export function liso(q) {
  const px = []; for (let i = 0; i < q.length; i += 32) if (q[i + 3] > 200) { const r = q[i], g = q[i + 1], b = q[i + 2], M = Math.max(r, g, b), m = Math.min(r, g, b), c = M - m;
    const h = !c ? 0 : M === r ? ((g - b) / c + 6) % 6 : M === g ? (b - r) / c + 2 : (r - g) / c + 4; px.push({ r, g, b, c, h: h * 60, l: luma(r, g, b) }); }
  if (px.length < 200) return '';
  const col = px.filter(p => p.c >= 22 && p.l > 35), fc = col.length / px.length;
  const ls = px.map(p => p.l).sort((a, b) => a - b), lmed = ls[Math.floor(ls.length / 2)];
  if (fc < 0.12) return lmed > 185 ? 'blanco' : lmed < 80 ? 'negro' : '';   // casi sin color (los grises medios se dejan)
  if (fc < 0.7) return '';   // parte con color y parte sin: varios colores
  const bins = new Array(12).fill(0); col.forEach(p => bins[Math.round(p.h / 30) % 12]++);
  const cen = bins.indexOf(Math.max(...bins)) * 30, d = p => { const x = Math.abs(p.h - cen) % 360; return Math.min(x, 360 - x); };
  const mios = col.filter(p => d(p) <= 35); if (mios.length / col.length < 0.9) return '';   // otro tono con peso: rayas o estampado
  mios.sort((a, b) => a.l - b.l); const t = mios.slice(Math.floor(mios.length * 0.5), Math.floor(mios.length * 0.9));
  return '#' + ['r', 'g', 'b'].map(k => Math.round(t.reduce((a, p) => a + p[k], 0) / t.length).toString(16).padStart(2, '0')).join('');
}
export function corregir(q, W, H, color) {
  color = normaColor(color); if (!color) color = liso(q);
  if (color === 'luz') { exponer(q); const lut = []; for (let u = 0; u < 256; u++) lut[u] = Math.round(255 * Math.pow(u / 255, 0.84)); for (let z = 0; z < q.length; z += 4) if (q[z + 3]) { q[z] = lut[q[z]]; q[z + 1] = lut[q[z + 1]]; q[z + 2] = lut[q[z + 2]]; } return 'luz'; }   // y un poco más de luz en los medios (P6-03 se veía oscura)   // calzado sin COLOR: solo la exposición (como hacían antes las stories), el color no se toca
  const hex = /^#[0-9a-f]{6}$/.test(color) ? [1, 3, 5].map(i => parseInt(color.substr(i, 2), 16)) : null;
  const blanca = color === 'blanco', neutro = NEUTROS.includes(color), tonoReal = hex || COLORES[color];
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
  let modo = neutro || (!tonoReal && (satMedia < 0.04 || colFr < 0.3)) ? 'blanca' : 'varios', ref = null, tope = 1.6;
  if (tonoReal) {   // se sabe el color: ese tono, con la luz media de la prenda
    // con un tono exacto (#rrggbb, elegido en la app con el selector o el cuentagotas) la prenda bien iluminada sale de ese tono;
    // con un nombre, el tono de la tabla con la luz media de la foto
    modo = 'color'; tope = hex ? 3 : 2.4; const Lt = luma(...tonoReal); ref = hex ? hex.slice() : tonoReal.map(v => v * T75 / Lt);
  } else if (modo === 'blanca') {   // D: luz y color parejos; si es de un tono muy pálido, lo conserva a medias
    // si se sabe que es blanca (columna COLOR = Blanco), blanco puro; si no, un tono muy pálido se conserva a medias.
    // Los logos y estampados oscuros no cuentan para la luz suave, así que no se aclaran ni dejan halo.
    const Lm = luma(...media); ref = media.map(v => (Lm + (v - Lm) * (neutro ? 0 : 0.5)) * (neutro && !blanca ? Lm : T90) / Lm);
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
    else {
      // con tono exacto (3-dic, «se ve artificial»): el color se iguala del todo, pero se conserva un poco de la luz de la foto
      // (SOMBRA) y los claros se suavizan en vez de quemarse, para que no quede plano
      const sb = hex ? Math.pow(Math.max(20, luma(B[o], B[o + 1], B[o + 2])) / Math.max(20, luma(...ref)), SOMBRA) : 1;
      for (let c = 0; c < 3; c++) { let v = q[p + c] * Math.max(0.6, Math.min(tope, ref[c] / Math.max(20, B[o + c]))) * sb; if (hex && v > 205) v = 205 + 50 * (1 - Math.exp(-(v - 205) / 50)); q[p + c] = Math.min(255, v); }   // con tope: lo oscuro de verdad no se vuelve gris
    }
  }
  if (modo !== 'color' && (!neutro || blanca)) exponer(q);   // exposición (no en lo que se sabe gris o negro)
  return modo;
}
// exposición: las blancas que salen grises, cerca del blanco; las grises de verdad, poco; lo oscuro de verdad apenas se toca
function exponer(q) {
  const mx = []; for (let j = 0; j < q.length; j += 64) if (q[j + 3] > 200) mx.push(Math.max(q[j], q[j + 1], q[j + 2])); mx.sort((a, b) => a - b);
  const c95 = mx[Math.floor(mx.length * 0.95)] || 230;
  const g = c95 > 180 ? Math.max(1, Math.min(1.45, 246 / c95)) : c95 > 150 ? Math.max(1, Math.min(1.1, 246 / c95)) : Math.max(1, Math.min(1.08, 200 / c95)), gam = c95 > 180 ? 0.86 : 1;
  if (g > 1.01 || gam < 1) { const lut = []; for (let u = 0; u < 256; u++) lut[u] = Math.round(255 * Math.pow(Math.min(1, u * g / 255), gam)); for (let z = 0; z < q.length; z += 4) { q[z] = lut[q[z]]; q[z + 1] = lut[q[z + 1]]; q[z + 2] = lut[q[z + 2]]; } }
}

async function corregirArchivo(ent, color) {
  const { data, info } = await sharp(fs.readFileSync(ent)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const modo = corregir(data, info.width, info.height, color);
  return { modo, img: sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }) };
}

// qué hay que (re)hacer: recorte nuevo, COLOR cambiado o corrector nuevo (VERSION); el calzado sin COLOR, solo la luz
export function pendientes(j, L, C) {
  const calzado = new Set(j.calzado || []), colores = j.colores || {}, out = [];
  for (const id of new Set(j.recortar || [])) {
    if (!L[id]) continue;
    const col = normaColor(colores[id]); const cc = calzado.has(id) && !col ? 'luz' : col;   // calzado sin color: solo exposición
    if (!C[id] || C[id].v !== L[id] || C[id].color !== cc || C[id].ver !== VERSION) out.push([id, cc]);
    continue;
  }
  return out;
}
export async function catalogo() {
  const CATALOGO = 'https://script.google.com/macros/s/AKfycbynX0uyyQP_IRfgeq2PDNimsdVhW-XDuew0iCyHbbAQEdwbvOJdPtTXObQja99QAfIvLw/exec?formato=json';
  const r = await fetch(CATALOGO, { redirect: 'follow' }); if (!r.ok) throw new Error('catálogo: ' + r.status);
  const j = await r.json(); if (!Array.isArray(j.calzado) || !j.colores) throw new Error('el catálogo aún no da calzado y colores');
  return j;
}
const leer = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return {}; } };

const [, , A, B2, C3] = process.argv;
if (A === '--pendientes') {
  const n = pendientes(await catalogo(), leer(B2 + '/lista.json'), leer(B2 + '/color.json')).length;
  console.log(n + ' recortes con el color pendiente'); if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'c=' + n + '\n');
} else if (B2) { const r = await corregirArchivo(A, C3); await r.img.png().toFile(B2); console.log(r.modo); }
else if (A) {
  const j = await catalogo(), L = leer(A + '/lista.json'), C = leer(A + '/color.json'); fs.mkdirSync(A + '/crudo', { recursive: true });
  let n = 0;
  for (const [id, col] of pendientes(j, L, C)) {
    const f = A + '/' + id + '.webp', cr = A + '/crudo/' + id + '.webp';
    if (!fs.existsSync(f)) continue;
    // el crudo: si el recorte es nuevo (lista cambió desde la última corrección) o no hay crudo, el recorte actual es el crudo
    if (!fs.existsSync(cr) || !C[id] || C[id].v !== L[id]) fs.copyFileSync(f, cr);
    if (col === null) { fs.copyFileSync(cr, f); delete C[id]; }
    else { const x = await corregirArchivo(cr, col); fs.writeFileSync(f, await x.img.webp({ quality: 84, alphaQuality: 92 }).toBuffer()); console.log(id, col || 'auto', x.modo); }
    L[id] = Date.now().toString(36) + n; if (col !== null) C[id] = { v: L[id], color: col, ver: VERSION }; n++;
  }
  fs.writeFileSync(A + '/lista.json', JSON.stringify(L)); fs.writeFileSync(A + '/color.json', JSON.stringify(C));
  console.log(n + ' recortes corregidos');
}
