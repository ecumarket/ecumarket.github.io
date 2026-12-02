// Rellena los huecos cerrados y OSCUROS del recorte (interior de la zapatilla); los claros son fondo y se quedan fuera
import sharp from 'sharp'; import fs from 'fs'; const D=process.argv[2];
for(const f of fs.readdirSync(D)){const {data,info:{width:W,height:H}}=await sharp(D+'/'+f).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const v=new Uint8Array(W*H);let tot=0;
 for(let s=0;s<W*H;s++){if(v[s]||data[s*4+3]>200)continue;const st=[s],r=[];v[s]=1;let b=false,l=0,al=0;
  while(st.length){const i=st.pop(),x=i%W,y=(i/W)|0;r.push(i);l+=data[i*4]*.3+data[i*4+1]*.59+data[i*4+2]*.11;if(!x||!y||x===W-1||y===H-1){b=true;}
   for(const j of [x?i-1:-1,x<W-1?i+1:-1,y?i-W:-1,y<H-1?i+W:-1])if(j>=0&&!v[j]&&data[j*4+3]<=200){v[j]=1;st.push(j);}}
  if(!b&&r.length>30&&l/r.length<62){for(const i of r)data[i*4+3]=255;tot+=r.length;}}
 if(tot){await sharp(data,{raw:{width:W,height:H,channels:4}}).png().toFile(D+'/x.tmp');fs.renameSync(D+'/x.tmp',D+'/'+f);console.log(f,tot);}}
