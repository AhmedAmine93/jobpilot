// Minimal selectable-text A4 PDF, no third-party service or font dependencies.
const EXTRA="€\u0000‚ƒ„…†‡ˆ‰Š‹Œ\u0000Ž\u0000\u0000‘’“”•–—˜™š›œ\u0000žŸ";
function byte(c){
 const n=c.codePointAt(0);if(n>=32&&n<=126||n>=160&&n<=255)return n;
 const ix=EXTRA.indexOf(c);if(ix>=0&&c!=="\u0000")return 128+ix;
 throw Error("Le modèle PDF ne prend pas en charge le caractère « "+c+" ». Utilise l’impression navigateur pour ce texte.");
}
function literal(s){return "("+Array.from(s,c=>{const b=byte(c);return b<32||b>126?"\\"+b.toString(8).padStart(3,"0"):["(",")","\\"].includes(c)?"\\"+c:c;}).join("")+")";}
function width(s,size){
 return Array.from(s,c=>/[ilI.,:;'!|]/.test(c)?.31:/[MW@%]/.test(c)?.94:/[mw]/.test(c)?.82:/[ \-]/.test(c)?.36:/[A-Z0-9]/.test(c)?.69:.59).reduce((a,b)=>a+b,0)*size;
}
function wrap(s,size,max=495){
 const lines=[];let line="";
 for(const word of s.split(/\s+/)){
  if(!word)continue;
  if(width((line?line+" ":"")+word,size)<=max){line+=(line?" ":"")+word;continue;}
  if(line){lines.push(line);line="";}
  let chunk="";for(const ch of word){if(width(chunk+ch,size)>max){lines.push(chunk);chunk="";}chunk+=ch;}line=chunk;
 }
 if(line)lines.push(line);return lines;
}
function heading(line){return line.length<=70&&/[A-ZÀ-ÖØ-Þ]/.test(line)&&line===line.toUpperCase()&&!/[0-9@]/.test(line);}
export function createCvPdf(value,{layout="standard"}={}){
 if(!["standard","compact"].includes(layout))throw Error("Modèle PDF invalide.");const compact=layout==="compact";
 const text=String(value??"").normalize("NFC").replace(/\r\n?/g,"\n").replace(/\t/g," ").replace(/[\u202f\u2009]/g," ").trim();
 if(!text||text.length>60000)throw Error("Le texte du CV doit contenir entre 1 et 60 000 caractères.");
 // Reject rather than discard unsupported names or claims.
 for(const c of text)if(c!=="\n")byte(c);
 const pages=[];let ops=[],y=788;
 const emit=(s,size,bold,x,color)=>{ops.push("BT /"+(bold?"F2":"F1")+" "+size+" Tf "+color+" rg 1 0 0 1 "+x+" "+y+" Tm "+literal(s)+" Tj ET");y-=size+(compact?2:4);};
 const flush=()=>{if(ops.length){pages.push(ops);ops=[];}y=788;};
 const lines=text.split("\n");let first=true;
 for(const raw of lines){
  const line=raw.trim();if(!line){if(y<60)flush();else y-=6;continue;}
  const title=first;first=false;
  const section=!title&&heading(line),size=title?(compact?18:20):section?(compact?11:12):(compact?9.5:10.5), color=title||section?"0.08 0.20 0.31":"0.13 0.16 0.20";
  if(section){y-=7;if(y<100)flush();}
  const wrapped=wrap(line,size);
  for(const s of wrapped){if(y<54)flush();emit(s,size,title||section,50,color);}
  if(title){ops.push("0.12 0.32 0.43 RG 1 w 50 "+(y-2)+" m 545 "+(y-2)+" l S");y-=13;}
  if(section)y-=3;
 }
 flush();
 const objects=[null,"<< /Type /Catalog /Pages 2 0 R >>",null,"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>","<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"];
 const kids=[];
 for(const [i,page] of pages.entries()){
  const pageId=objects.length,streamId=pageId+1;kids.push(pageId+" 0 R");
  objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents "+streamId+" 0 R >>");
  const foot="BT /F1 9 Tf 0.4 0.45 0.5 rg 1 0 0 1 500 29 Tm "+literal((i+1)+" / "+pages.length)+" Tj ET";
  const content=[...page,foot].join("\n")+"\n";
  objects.push("<< /Length "+Buffer.byteLength(content,"ascii")+" >>\nstream\n"+content+"endstream");
 }
 objects[2]="<< /Type /Pages /Count "+pages.length+" /Kids ["+kids.join(" ")+"] >>";
 let pdf="%PDF-1.4\n% JobPilot CV\n";const offsets=[0];
 for(let i=1;i<objects.length;i++){offsets.push(Buffer.byteLength(pdf,"ascii"));pdf+=i+" 0 obj\n"+objects[i]+"\nendobj\n";}
 const xref=Buffer.byteLength(pdf,"ascii");
 pdf+="xref\n0 "+objects.length+"\n0000000000 65535 f \n"+offsets.slice(1).map(n=>String(n).padStart(10,"0")+" 00000 n \n").join("")+"trailer\n<< /Size "+objects.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";
 return Buffer.from(pdf,"ascii");
}
