// PNG recortados -> webp para la web pública + lista.json {id: versión}
import sharp from 'sharp'; import fs from 'fs'; const [,,EN,SA]=process.argv; fs.mkdirSync(SA,{recursive:true}); let L={}; try{L=JSON.parse(fs.readFileSync(SA+'/lista.json'))}catch(e){} let tot=0;
for(const f of fs.readdirSync(EN).filter(x=>/\.png$/.test(x))){const id=f.slice(0,-4),b=await sharp(EN+'/'+f).resize(1100,1100,{fit:'inside',withoutEnlargement:true}).webp({quality:84,alphaQuality:92}).toBuffer();const o=SA+'/'+id+'.webp';if(!fs.existsSync(o)||!fs.readFileSync(o).equals(b)){fs.writeFileSync(o,b);L[id]=Date.now().toString(36)}tot+=b.length}
fs.writeFileSync(SA+'/lista.json',JSON.stringify(L,null,0)); console.log(Object.keys(L).length,Math.round(tot/1024)+' KB');
