import {normalize,safeUrl,CATEGORIES} from "../public/core.mjs";
import {xlsxRows} from "./office-docs.mjs";
const aliases={title:["poste","titre","intitule","title","metier"],company:["entreprise","societe","company","employeur"],location:["ville","lieu","location","localisation"],url:["url","lien","link","annonce"],description:["description","missions","texte"],skills:["competences","skills"],salary:["salaire","salary"],experience:["experience","anciennete"],category:["categorie","category"],contract:["contrat","contract"],hours:["horaires","hours"],remote:["teletravail","remote"],published:["publication","published","date"]};
function csv(text){const delim=text.split(/\r?\n/)[0].includes(";")?";":text.split(/\r?\n/)[0].includes("\t")?"\t":",";const rows=[];let row=[],value="",quote=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quote&&text[i+1]==='"'){value+='"';i++;}else quote=!quote;}else if(!quote&&c===delim){row.push(value);value="";}else if(!quote&&c==="\n"){row.push(value.replace(/\r$/,""));rows.push(row);row=[];value="";if(rows.length>3001)throw Error("3 000 lignes maximum.");}else value+=c;}if(quote)throw Error("Guillemets CSV non fermés.");if(value||row.length)rows.push([...row,value]);return rows;}
const plain=s=>String(s??"").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,"").replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').trim();
function fromRows(grid,mapping={}){
 const [head=[],...rows]=grid;const keys=head.map(normalize);
 const map={};for(const [key,names] of Object.entries(aliases)){const provided=mapping[key];const i=Number.isInteger(provided)&&provided>=0&&provided<head.length?provided:keys.findIndex(x=>names.includes(x));if(i>=0)map[key]=i;}
 if(map.title==null||map.company==null)return {headers:head,rows:[],invalid:rows.length,needsMapping:true,mapping:map};
 const result=[],invalid=[];for (const [i,row] of rows.entries()){const job=Object.fromEntries(Object.entries(map).map(([k,j])=>[k,plain(row[j]).slice(0,k==="description"?40000:2000)]));if(!job.title||!job.company){invalid.push(i+2);continue;}job.url=safeUrl(job.url)||"";job.category=CATEGORIES.includes(job.category)?job.category:"Autres métiers";job.source="Import fichier";result.push(job);}
 return {headers:head,mapping:map,rows:result,invalid:invalid.length,invalidRows:invalid.slice(0,100),needsMapping:false};
}
export function previewOffers(bytes,format,mapping){
 if(format==="xlsx")return fromRows(xlsxRows(bytes),mapping);
 const text=bytes.toString("utf8").replace(/^\ufeff/,"");if(format==="csv")return fromRows(csv(text),mapping);
 if(format==="json"){const o=JSON.parse(text),rows=Array.isArray(o)?o:o.jobs;if(!Array.isArray(rows)||rows.length>3000)throw Error("JSON d'offres invalide.");return fromRows([Object.keys(aliases),...rows.map(r=>Object.keys(aliases).map(k=>r?.[k]??""))],Object.fromEntries(Object.keys(aliases).map((k,i)=>[k,i])));}
 if(format==="html"||format==="md"){
  const url=text.match(/https?:\/\/[^\s<>"')]+/)?.[0]||"",title=plain(text.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]||text.match(/^#\s+(.+)$/m)?.[1]||"");
  return {headers:[],mapping:{},rows:[{title,company:"",url:safeUrl(url)||"",description:plain(text).slice(0,40000),category:"Autres métiers",source:"Import manuel : compléter"}],invalid:0,needsMapping:false};
 }
 throw Error("CSV, JSON, XLSX, HTML ou Markdown requis.");
}
