import test from "node:test";
import assert from "node:assert/strict";
import {analyze,makeCV,makeLetter,classifyMail,matchMail,safeUrl} from "../public/core.mjs";
const cv="Candidat fictif\nIngénierie logicielle\nContact fictif\n\nCOMPÉTENCES\nSQL, PostgreSQL, Oracle, API REST et tests.\nEXPÉRIENCE\nEntreprise fictive | 2020 - 2022";
const offer={id:"test",title:"Test Oracle SQL Terraform",company:"Entreprise fictive",description:"Oracle SQL Terraform",category:"Bases de données",status:"À étudier"};
test("reconnaît les compétences et l'écart",()=>{const a=analyze(offer,cv);assert.ok(a.matched.includes("Oracle"));assert.ok(a.gaps.includes("Terraform"));assert.equal(analyze(offer,"").index,0);});
test("génère un CV et une lettre sans modifier les faits",()=>{const draft=makeCV(offer,cv);assert.match(draft,/2020 - 2022/);for(const line of cv.split("\n"))assert.ok(draft.includes(line));assert.match(makeLetter(offer,cv).body,/Entreprise fictive/);assert.match(makeCV(offer,""),/Ajoute ton CV/);});
test("classe et rapproche les messages sans mutation",()=>{const m={subject:"Entretien Entreprise fictive",sender:"Entreprise fictive",preview:"Merci pour votre candidature."};assert.equal(classifyMail(m),"Entretien");assert.equal(matchMail(m,[offer])[0].id,"test");assert.equal(offer.status,"À étudier");assert.equal(safeUrl("javascript:alert(1)"),"");});
