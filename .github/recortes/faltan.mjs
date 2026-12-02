// Qué fotos aún no tienen recorte. Sin dependencias: decide si hace falta instalar el modelo.
// Escribe en fotos/<id>.jpg las que faltan (copia web de Drive, pública por enlace) y deja "n=<cuántas>" en GITHUB_OUTPUT.
import fs from 'fs';
const CATALOGO = 'https://script.google.com/macros/s/AKfycbynX0uyyQP_IRfgeq2PDNimsdVhW-XDuew0iCyHbbAQEdwbvOJdPtTXObQja99QAfIvLw/exec?formato=json';
const RAIZ = new URL('../../', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const DIR = RAIZ + 'recortes', FOTOS = new URL('./fotos/', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const lista = JSON.parse(fs.readFileSync(DIR + '/lista.json', 'utf8'));
const r = await fetch(CATALOGO, { redirect: 'follow' }); if (!r.ok) throw new Error('catálogo: ' + r.status);
const ids = [...new Set((await r.json()).recortar || [])].filter(id => /^[\w-]{10,}$/.test(id));
const faltan = ids.filter(id => !lista[id]);
fs.mkdirSync(FOTOS, { recursive: true }); let n = 0;
for (const id of faltan) {
  const f = await fetch('https://drive.google.com/thumbnail?id=' + id + '&sz=w1400', { redirect: 'follow' });
  if (!f.ok || !/image\//.test(f.headers.get('content-type') || '')) { console.log('sin foto', id, f.status); continue; }
  fs.writeFileSync(FOTOS + id + '.jpg', Buffer.from(await f.arrayBuffer())); n++;
}
console.log(ids.length + ' fotos para stories, ' + faltan.length + ' sin recorte, ' + n + ' descargadas');
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'n=' + n + '\n');
