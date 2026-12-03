// Versión SIN PERCHA de cada recorte de ropa (para la web y las stories; el perchero de las stories usa el recorte con percha).
// Un modelo de ropa (Xenova/segformer_b2_clothes, licencia MIT) dice qué es prenda; se borra lo que no lo es en la parte de arriba
// (la percha), conservando los bordes finos del recorte. Se quitan también los trozos sueltos y la punta del gancho si es de otro color.
//   node percha.mjs --pendientes <recortes>   cuántos faltan (sin instalar nada)
//   node percha.mjs <recortes>                 los hace → <recortes>/sinpercha/<id>.webp y sinpercha/lista.json {id: {v, hay}}
// v = versión del recorte del que sale (lista.json); hay = se quitó algo (si no, se usa el recorte normal).
// En sinpercha/no.json van las prendas donde el modelo no acierta (la percha se confunde con tirantes): no se tocan; su versión sin percha, si la hay, se hizo a mano
// y vale mientras no cambie el recorte. Si hay sinpercha/mascara/<id>.png (gris, del tamaño del recorte: blanco = se queda, negro = fuera), se vuelve a aplicar
// sola cuando cambia el recorte o su color (3-dic: al cambiar el COLOR de P2-14 se perdía la versión hecha a mano). Sin máscara, se borra y queda con percha.
import fs from 'fs';
const CATALOGO = 'https://script.google.com/macros/s/AKfycbynX0uyyQP_IRfgeq2PDNimsdVhW-XDuew0iCyHbbAQEdwbvOJdPtTXObQja99QAfIvLw/exec?formato=json';
const leer = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return {}; } };

export function pendientes(j, L, S, NO) {
  const calzado = new Set(j.calzado || []), out = [];
  for (const id of new Set(j.recortar || [])) if (L[id] && !calzado.has(id) && (!S[id] || S[id].v !== L[id] || S[id].no !== !!NO[id] || (!NO[id] && (S[id].ver || 1) !== VERSION))) out.push(id);
  return out;
}

function dist(m, W, H) {   // distancia (chamfer 3-4) de cada píxel con m=1 al píxel m=0 más cercano
  const d = new Float32Array(W * H); for (let i = 0; i < W * H; i++) d[i] = m[i] ? 1e9 : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!d[i]) continue; let v = d[i]; if (x > 0) v = Math.min(v, d[i - 1] + 3); if (y > 0) { v = Math.min(v, d[i - W] + 3); if (x > 0) v = Math.min(v, d[i - W - 1] + 4); if (x < W - 1) v = Math.min(v, d[i - W + 1] + 4); } d[i] = v; }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (!d[i]) continue; let v = d[i]; if (x < W - 1) v = Math.min(v, d[i + 1] + 3); if (y < H - 1) { v = Math.min(v, d[i + W] + 3); if (x < W - 1) v = Math.min(v, d[i + W + 1] + 4); if (x > 0) v = Math.min(v, d[i + W - 1] + 4); } d[i] = v; }
  for (let i = 0; i < W * H; i++) d[i] /= 3; return d;
}

/** Devuelve el webp sin percha, o null si no hay nada que quitar. */
export const VERSION = 4;   // sube si cambia cómo se quita la percha (se rehacen las automáticas)
export async function sinPercha(seg, sharp, buf, tmp) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); const W = info.width, H = info.height, N = W * H;
  fs.writeFileSync(tmp, await sharp(buf).flatten({ background: '#ffffff' }).png().toBuffer());
  const ropa = (await seg(tmp)).filter(x => !/Background|Face|Hair|Arm|Leg|Hat|Sunglasses/i.test(x.label)); if (!ropa.length) return null;
  const MW = ropa[0].mask.width, MH = ropa[0].mask.height, noRopa = new Uint8Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const j = Math.min(MH - 1, (y * MH / H) | 0) * MW + Math.min(MW - 1, (x * MW / W) | 0); noRopa[y * W + x] = ropa.some(z => z.mask.data[j] > 127) ? 0 : 1; }
  const lejos = dist(noRopa, W, H);   // lo lejos que está cada píxel de la prenda
  let y0 = H, y1 = 0, area = 0; for (let i = 0; i < N; i++) if (data[i * 4 + 3] > 40) { const y = (i / W) | 0; y0 = Math.min(y0, y); y1 = Math.max(y1, y); area++; }
  // solo lo que sobresale POR ENCIMA de la prenda (por columnas): lo que se ve de la percha dentro del cuello se queda (3-dic, Dilan: se comía la prenda y quedaba artificial)
  // la prenda = la mancha de ropa más grande (el modelo marca a veces trocitos de la percha como ropa)
  const R0 = new Uint8Array(MW * MH); for (let j = 0; j < MW * MH; j++) R0[j] = ropa.some(z => z.mask.data[j] > 127) ? 1 : 0;
  const et = new Int32Array(MW * MH).fill(-1), tm = []; for (let s0 = 0; s0 < MW * MH; s0++) { if (!R0[s0] || et[s0] >= 0) continue; const k = tm.length; let n = 0; const st = [s0]; et[s0] = k;
    while (st.length) { const j = st.pop(); n++; const x = j % MW, y = (j / MW) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= MW || Y >= MH) continue; const q = Y * MW + X; if (R0[q] && et[q] < 0) { et[q] = k; st.push(q); } } } tm.push(n); }
  const gr = tm.indexOf(Math.max(...tm)), cimaM = new Int32Array(MW).fill(MH); for (let x = 0; x < MW; x++) for (let y = 0; y < MH; y++) if (et[y * MW + x] === gr) { cimaM[x] = y; break; }
  const cima = new Int32Array(W); for (let x = 0; x < W; x++) { const c = cimaM[Math.min(MW - 1, (x * MW / W) | 0)]; cima[x] = c >= MH ? H : Math.round(c * H / MH); }
  // y por los lados: lo que asoma fuera del ancho de la prenda en esa altura (las puntas de la percha más allá de los tirantes)
  const izq = new Int32Array(H).fill(W), der = new Int32Array(H).fill(-1);
  for (let y = 0; y < H; y++) { const fy = Math.min(MH - 1, (y * MH / H) | 0); for (let X = 0; X < MW; X++) if (et[fy * MW + X] === gr) { izq[y] = Math.min(izq[y], Math.floor(X * W / MW)); der[y] = Math.max(der[y], Math.ceil((X + 1) * W / MW)); } }
  const marg = W * 0.018, lim = y0 + (y1 - y0) * 0.45; let quit = 0;
  for (let i = 0; i < N; i++) { if ((i / W | 0) > lim || data[i * 4 + 3] <= 10) continue; { const x = i % W, y = (i / W) | 0, fuera = x < izq[y] - marg * 0.5 || x > der[y] + marg * 0.5; if (y >= cima[x] - marg && !fuera) continue; } if (lejos[i] > marg) { quit++; data[i * 4 + 3] = 0; } else if (lejos[i] > marg - 4) data[i * 4 + 3] = Math.round(data[i * 4 + 3] * (marg - lejos[i]) / 4); }
  // trozos sueltos de percha: fuera todo lo que no esté unido a la prenda
  const m = new Uint8Array(N); for (let i = 0; i < N; i++) m[i] = data[i * 4 + 3] > 40 ? 1 : 0; const lab = new Int32Array(N).fill(-1), tam = [];
  for (let s0 = 0; s0 < N; s0++) { if (!m[s0] || lab[s0] >= 0) continue; const k = tam.length; let n = 0; const st = [s0]; lab[s0] = k;
    while (st.length) { const i = st.pop(); n++; const x = i % W, y = (i / W) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = Y * W + X; if (m[j] && lab[j] < 0) { lab[j] = k; st.push(j); } } } tam.push(n); }
  const big = tam.indexOf(Math.max(...tam));
  for (let i = 0; i < N; i++) if (data[i * 4 + 3] > 0 && lab[i] !== big) { if (lab[i] >= 0) { data[i * 4 + 3] = 0; quit++; continue; } const x = i % W, y = (i / W) | 0; let cerca = false;
    for (let dy = -3; dy <= 3 && !cerca; dy++) for (let dx = -3; dx <= 3; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && lab[Y * W + X] === big) { cerca = true; break; } } if (!cerca) data[i * 4 + 3] = 0; }
  // punta del gancho: filas de arriba muy estrechas, de UN solo trozo (dos trozos = tirantes) y de otro color que la prenda
  const anch = new Int32Array(H), trozos = new Int32Array(H); let max = 0, R = 0, G = 0, B = 0, n = 0;
  for (let y = 0; y < H; y++) { let dentro = false; for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, s = data[i + 3] > 40; if (s) { anch[y]++; if (!dentro) trozos[y]++; if (y > H * 0.4) { R += data[i]; G += data[i + 1]; B += data[i + 2]; n++; } } dentro = s; } max = Math.max(max, anch[y]); }
  let t = 0; while (t < H && !anch[t]) t++; let c = t; while (c < H && anch[c] < max * 0.2) c++;
  if (n && c - t > 4 && c - t < H * 0.1) {
    let r = 0, g = 0, b = 0, k = 0, uno = true; for (let y = t; y < c; y++) { if (trozos[y] > 1) uno = false; for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (data[i + 3] > 40) { r += data[i]; g += data[i + 1]; b += data[i + 2]; k++; } } }
    if (uno && k && Math.hypot(r / k - R / n, g / k - G / n, b / k - B / n) > 45) { quit += k; for (let y = 0; y < Math.min(H, c + 6); y++) { const f = y < c ? 0 : (y - c + 1) / 7; for (let x = 0; x < W; x++) { const i = (y * W + x) * 4 + 3; data[i] = Math.round(data[i] * f); } } }
  }
  if (quit < area * 0.002 || quit > area * 0.15) return null;   // nada que quitar, o demasiado (algo ha ido mal): se deja el recorte normal
  return sharp(data, { raw: { width: W, height: H, channels: 4 } }).trim({ threshold: 1 }).webp({ quality: 84, alphaQuality: 92 }).toBuffer();
}

/** Versión sin percha hecha a mano guardada como máscara: se aplica al recorte (mismo tamaño) y se ajusta a la prenda. */
export async function conMascara(sharp, buf, masc) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const m = await sharp(masc).extractChannel(0).resize(info.width, info.height, { fit: 'fill' }).raw().toBuffer();
  for (let i = 0; i < info.width * info.height; i++) data[i * 4 + 3] = Math.min(data[i * 4 + 3], m[i]);
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).trim({ threshold: 1 }).webp({ quality: 84, alphaQuality: 92 }).toBuffer();
}

const [, , A, B] = process.argv;
if (A === '--pendientes') {
  const r = await fetch(CATALOGO, { redirect: 'follow' }); const j = await r.json();
  const n = pendientes(j, leer(B + '/lista.json'), leer(B + '/sinpercha/lista.json'), leer(B + '/sinpercha/no.json')).length;
  console.log(n + ' recortes sin su versión sin percha'); if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'p=' + n + '\n');
} else if (A && fs.existsSync(A + '/lista.json')) {
  const r = await fetch(CATALOGO, { redirect: 'follow' }); const j = await r.json();
  const L = leer(A + '/lista.json'), S = leer(A + '/sinpercha/lista.json'), NO = leer(A + '/sinpercha/no.json'); fs.mkdirSync(A + '/sinpercha', { recursive: true });
  const ids = pendientes(j, L, S, NO); if (!ids.length) { console.log('0 pendientes'); process.exit(0); }
  const sharp = (await import('sharp')).default; sharp.cache(false);
  const seg = ids.some(id => !NO[id]) ? await (await import('@huggingface/transformers')).pipeline('image-segmentation', 'Xenova/segformer_b2_clothes', { dtype: 'fp32' }) : null;
  const tmp = A + '/sinpercha/_tmp.png';
  for (const id of ids) {
    const f = A + '/' + id + '.webp', o = A + '/sinpercha/' + id + '.webp'; if (!fs.existsSync(f)) continue;
    const mf = A + '/sinpercha/mascara/' + id + '.png';
    const b = NO[id] ? (fs.existsSync(mf) ? await conMascara(sharp, fs.readFileSync(f), fs.readFileSync(mf)) : null) : await sinPercha(seg, sharp, fs.readFileSync(f), tmp);
    if (b) fs.writeFileSync(o, b); else if (fs.existsSync(o)) fs.unlinkSync(o);
    S[id] = { v: L[id], hay: !!b, no: !!NO[id], ver: VERSION }; console.log(id, b ? 'sin percha' : 'igual');
  }
  if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  fs.writeFileSync(A + '/sinpercha/lista.json', JSON.stringify(S));
}
