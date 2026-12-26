import {inflateRawSync} from "node:zlib";
const fail=message=>{throw Object.assign(Error(message),{status:400});};
const escapeXml=s=>String(s??"").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
const unxml=s=>String(s??"").replace(/&(?:lt|gt|amp|quot|apos|#(?:\d+|x[\da-f]+));/gi,x=>{const a={"&lt;":"<","&gt;":">","&amp;":"&","&quot;":'"',"&apos;":"'"}[x];if(a)return a;const n=x.startsWith("&#x")?parseInt(x.slice(3,-1),16):x.startsWith("&#")?Number(x.slice(2,-1)):0;return Number.isInteger(n)&&n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):"";});
const cap=12*1024*1024;
export function decodeUpload(b,max=3*1024*1024){
 if(typeof b?.base64!=="string"||b.base64.length>Math.ceil(max/3)*4+4||!/^[A-Za-z0-9+/]+={0,2}$/.test(b.base64))fail("Fichier absent ou trop volumineux.");
 const bytes=Buffer.from(b.base64,"base64");if(!bytes.length||bytes.length>max)fail("Fichier trop volumineux.");return bytes;
}
// Read selected ZIP members only; no extraction to disk, no macros, no XML entity expansion.
export function readZip(bytes){
 if(bytes.length>5*1024*1024)fail("Archive Office trop volumineuse.");
 let end=bytes.length-22;while(end>=Math.max(0,bytes.length-65557)&&bytes.readUInt32LE(end)!==0x06054b50)end--;
 if(end<0||end>bytes.length-22||bytes.readUInt32LE(end)!==0x06054b50)fail("Archive ZIP invalide.");
 const count=bytes.readUInt16LE(end+10),start=bytes.readUInt32LE(end+16);if(count>300||start>=end)fail("Archive Office non prise en charge.");
 let cursor=start,total=0;const members=new Map();
 for(let i=0;i<count;i++){
  if(cursor+46>end||bytes.readUInt32LE(cursor)!==0x02014b50)fail("Répertoire ZIP invalide.");
  const flags=bytes.readUInt16LE(cursor+8),method=bytes.readUInt16LE(cursor+10),size=bytes.readUInt32LE(cursor+20),raw=bytes.readUInt32LE(cursor+24),nameLen=bytes.readUInt16LE(cursor+28),extra=bytes.readUInt16LE(cursor+30),comment=bytes.readUInt16LE(cursor+32),offset=bytes.readUInt32LE(cursor+42);
  if(cursor+46+nameLen+extra+comment>end||offset+30>start||flags&1||raw>cap||size>bytes.length)fail("Entrée ZIP invalide.");
  const name=bytes.subarray(cursor+46,cursor+46+nameLen).toString("utf8");cursor+=46+nameLen+extra+comment;
  if(!/^(?:word\/document\.xml|xl\/(?:sharedStrings\.xml|worksheets\/sheet[0-9]+\.xml))$/.test(name))continue;
  if(members.has(name)||bytes.readUInt32LE(offset)!==0x04034b50)fail("Entrée ZIP ambiguë.");
  const pos=offset+30+bytes.readUInt16LE(offset+26)+bytes.readUInt16LE(offset+28);
  if(pos+size>start||(total+=raw)>cap)fail("Archive décompressée trop volumineuse.");
  const input=bytes.subarray(pos,pos+size);let output;
  if(method===0)output=input;else if(method===8)output=inflateRawSync(input,{maxOutputLength:cap});else fail("Compression non prise en charge.");
  if(output.length!==raw)fail("Taille ZIP incohérente.");const xml=output.toString("utf8");if(/<!DOCTYPE|<!ENTITY/i.test(xml))fail("XML externe interdit.");
  members.set(name,xml);
 }
 return members;
}
export function docxText(bytes){
 const xml=readZip(bytes).get("word/document.xml");if(!xml)fail("Document Word non reconnu.");
 const text=[...xml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map(p=>[...p[0].matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>unxml(m[1])).join("")).join("\n").trim();
 if(!text)fail("Aucun texte Word reconnu.");return {text:text.slice(0,60000),engine:"DOCX local",warning:"Relis les tableaux, en-têtes et colonnes ; aucune modification automatique."};
}
function crc32(b){let v=0xffffffff;for(const x of b){v^=x;for(let j=0;j<8;j++)v=(v>>>1)^((v&1)?0xedb88320:0);}return (v^0xffffffff)>>>0;}
export function zipStored(entries){
 const files=[],central=[];let offset=0;
 for(const [name,value] of entries){const n=Buffer.from(name),b=Buffer.from(value),crc=crc32(b),l=Buffer.alloc(30),c=Buffer.alloc(46);
  l.writeUInt32LE(0x04034b50);l.writeUInt16LE(20,4);l.writeUInt32LE(crc,14);l.writeUInt32LE(b.length,18);l.writeUInt32LE(b.length,22);l.writeUInt16LE(n.length,26);
  c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt32LE(crc,16);c.writeUInt32LE(b.length,20);c.writeUInt32LE(b.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(offset,42);
  files.push(l,n,b);central.push(c,n);offset+=l.length+n.length+b.length;
 }
 const cd=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16);return Buffer.concat([...files,cd,end]);
}
export function createDocx(text,layout="standard"){
 if(typeof text!=="string"||!text.trim()||text.length>60000||!["standard","compact"].includes(layout))fail("Texte ou modèle invalide.");
 const size=layout==="compact"?20:22,space=layout==="compact"?50:100;
 const body=text.split(/\r?\n/).map((line,i)=>{const head=i===0||line.trim().length<70&&line.trim()===line.trim().toUpperCase()&&/[A-ZÀ-Ö]/.test(line);return '<w:p><w:pPr><w:spacing w:after="'+space+'"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="'+(head?size+4:size)+'"/>'+(head?'<w:b/>':'')+'</w:rPr><w:t xml:space="preserve">'+escapeXml(line)+'</w:t></w:r></w:p>';}).join("");
 return zipStored([["[Content_Types].xml",'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],["_rels/.rels",'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],["word/document.xml",'<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="850" w:right="850" w:bottom="850" w:left="850"/></w:sectPr></w:body></w:document>']]);
}
export function xlsxRows(bytes){
 const members=readZip(bytes),shared=[...(members.get("xl/sharedStrings.xml")||"").matchAll(/<si(?:\s[^>]*)?>[\s\S]*?<\/si>/g)].map(s=>[...s[0].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m=>unxml(m[1])).join(""));
 const sheet=members.get("xl/worksheets/sheet1.xml");if(!sheet)fail("Première feuille XLSX non reconnue.");
 return [...sheet.matchAll(/<row(?:\s[^>]*)?>[\s\S]*?<\/row>/g)].slice(0,3001).map(row=>{
  const cells=[];for(const cell of row[0].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)){
   const address=cell[1].match(/\br="([A-Z]+)\d+"/)?.[1];if(!address)continue;
   let index=0;for(const ch of address)index=index*26+ch.charCodeAt(0)-64;index--;if(index<0||index>=80)continue;
   const body=cell[2],type=cell[1].match(/\bt="([^"]+)"/)?.[1],v=body.match(/<v>([\s\S]*?)<\/v>/)?.[1]||"";
   cells[index]=/<f(?:\s|>)/.test(body)?"":type==="s"?shared[Number(v)]||"":type==="inlineStr"?[...body.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m=>unxml(m[1])).join(""):unxml(v);
  }return Array.from({length:cells.length},(_,i)=>cells[i]||"");
 });
}
