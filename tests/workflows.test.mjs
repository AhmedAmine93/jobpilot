import test from "node:test";
import assert from "node:assert/strict";
import {watchRepository} from "../lib/watch-presets.mjs";
import {extractPdfText} from "../lib/documents.mjs";
import {readJobPilotPdf} from "../lib/pdf-text.mjs";
import {createCvPdf} from "../lib/cv-pdf.mjs";
import {versionAttachment} from "../lib/application-docs.mjs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

test("veille multi-recherches : calendrier indépendant, priorité à la plus ancienne et arrêt global",()=>{
 const map=new Map([["watchConfig",{keywords:"SQL",auto:true,intervalHours:24}],["watchLastRun","2026-01-01T00:00:00Z"]]);
 const r=watchRepository({get:(k,d=null)=>map.get(k)??d,set:(k,v)=>map.set(k,v)});
 const a=r.selected(),b=r.save({create:true,label:"Tests fictifs",keywords:"QA",auto:true,intervalHours:48});
 const now=Date.parse("2026-01-01T12:00:00Z");
 assert.deepEqual(r.due(now).map(x=>x.id),[b.id]);
 r.mark(b.id,{lastRun:"2026-01-01T12:00:00Z"});
 assert.equal(r.due(now).length,0);
 assert.deepEqual(r.due(Date.parse("2026-01-02T03:00:00Z")).map(x=>x.id),[a.id]);
 r.save({id:b.id,keywords:"Test API",auto:true});assert.equal(r.requirePreset(b.id).lastRun,null);
 r.disableAll();assert.equal(r.due(Date.parse("2027-01-01")).length,0);
 r.remove(b.id);assert.equal(r.all().length,1);assert.throws(()=>r.remove(a.id),/au moins une/);
});
test("extraction PDF JobPilot : accents, œ, parenthèses et absence de pied de page",()=>{
 const text="Candidat fictif\nEXPÉRIENCE\nCréation d’API — œuvre (test) et qualité.";
 const pdf=createCvPdf(text),ex=readJobPilotPdf(pdf);
 assert.equal(ex,text);assert.ok(!ex.includes("1 / 1"));
 assert.equal(readJobPilotPdf(Buffer.from("%PDF-1.4\nGeneric")),null);
});
test("PDF externe : moteur substitué pour le test, résultat à valider et erreurs sans destruction",async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),"jobpilot-pdf-")),file=path.join(dir,"fixture.pdf");
 try{
  const bytes=Buffer.from("%PDF-1.4\nExternal fixture");await fs.writeFile(file,bytes);
  const r=await extractPdfText(bytes,{runner:async b=>{assert.equal(b,bytes);return "  Profil fictif\r\nSQL\f";}});
  assert.equal(r.ok,true);assert.equal(r.engine,"Poppler");assert.match(r.text,/Profil fictif\nSQL/);
  assert.equal((await extractPdfText(bytes,{runner:async()=>""})).ok,false);
  assert.equal((await extractPdfText(bytes,{runner:async()=>{throw Error("Extracteur indisponible");}})).error,"Extracteur indisponible");
  assert.equal((await fs.readFile(file)).toString(),"%PDF-1.4\nExternal fixture");
 }finally{const resolved=path.resolve(dir);assert.ok(resolved.startsWith(path.resolve(os.tmpdir())+path.sep+"jobpilot-pdf-"));await fs.rm(resolved,{recursive:true,force:true});}
});
test("candidature : le CV joint est une version enregistrée de la même offre",()=>{
 const v={job_id:"job-a",label:"CV fictif",text:"Candidat fictif\nSQL et tests"};
 const attach=versionAttachment(v,"job-a");assert.equal(attach.contentType,"application/pdf");assert.equal(attach.name,"cv_fictif.pdf");
 assert.match(readJobPilotPdf(Buffer.from(attach.contentBytes,"base64")),/SQL et tests/);
 assert.throws(()=>versionAttachment(v,"job-b"),/ne correspond pas/);assert.throws(()=>versionAttachment(null,"job-a"),/ne correspond pas/);
});
