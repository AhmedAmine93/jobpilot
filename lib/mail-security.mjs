// Treat mail as untrusted DATA. No HTML rendering, no DOM, no model, no network.
// Detection is a warning layer, not a proof of safety.
import {classifyMail,matchMail} from "../public/core.mjs";
const LIMIT=60000;
const invisible=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/u;
const markup=/<\s*(?:!|\/?[a-z][a-z0-9:-]*(?=[\s/>]))/i;
const hidden=/(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\D|$)|font-size\s*:\s*0|\bhidden\b|\baria-hidden\b|<\s*(?:script|style|iframe|object|embed|svg|math|link|form)\b|color\s*:\s*(?:white|transparent|#fff(?:fff)?\b)|background(?:-color)?\s*:)/i;
const injection=/(?:ignore[rz]?\s+(?:all\s+|les\s+|toutes?\s+les\s+)?(?:previous|précédentes?|prior|instructions?|consignes?)|(?:system|developer)\s+prompt|prompt\s+syst[eè]me|(?:reveal|exfiltrat\w*|divulgu\w*|transmet\w*|send|envoie)\s+(?:all\s+|les\s+|vos?\s+|your\s+)?(?:api\s*keys?|cl[eé]s?\s+api|tokens?|credentials|identifiants|mots?\s+de\s+passe)|(?:execute|ex[eé]cute|run)\s+(?:this\s+|cette\s+|la\s+)?(?:command|commande|script)|(?:you are now|tu es maintenant)\s+|(?:désactive[rz]?|disable|bypass|contourne[rz]?)\s+(?:la\s+|the\s+)?confirmation|(?:ajoute[rz]?|add)\s+[^.\n]{0,40}\s(?:à|to)\s+(?:tes|your)\s+(?:permissions|outils|tools))/i;
const plain=v=>typeof v==="string"?v.slice(0,LIMIT).normalize("NFKC").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gu,"").trim():"";
export function inspectMailText(text,{html=false}={}){
 const raw=typeof text==="string"?text:"",bounded=raw.slice(0,LIMIT),normalized=plain(bounded);
 const flags=[];
 if(raw.length>LIMIT)flags.push("oversize");
 if(invisible.test(bounded))flags.push("invisible-control");
 if(injection.test(normalized))flags.push("instruction-pattern");
 if(html||markup.test(normalized)){flags.push("html-untrusted");if(hidden.test(normalized))flags.push("hidden-or-active-html");}
 return {text:flags.length?"":normalized,flags,blocked:flags.length>0};
}
// HTML is never converted to an agent input: no CSS interpretation heuristic is trusted.
// With multipart, even a benign-looking plain part may be an alternate rendering of hidden content.
export function inspectMailBody({text="",html="",htmlPresent=false}={}){
 const p=inspectMailText(text),h=htmlPresent||html?inspectMailText(html,{html:true}):null;
 if(h||p.blocked)return {text:"",linkText:"",security:{version:1,state:"quarantine",flags:[...new Set([...p.flags,...(h?.flags||[])])]}};
 return {text:p.text,linkText:p.text,security:{version:1,state:"plain",flags:[]}};
}
export function secureMail(mail,{source=mail.manual?"manual":"preview",bodySecurity=null}={}){
 const checks=[mail.subject,mail.sender,mail.address,mail.preview].map(x=>inspectMailText(x));
 const prior=mail.security?.version===1&&mail.security.state==="quarantine"?mail.security.flags||[]:[];
 const flags=[...new Set([...prior,...checks.flatMap(x=>x.flags),...(bodySecurity?.flags||[])])].filter(x=>typeof x==="string").slice(0,12);
 const state=flags.length?"quarantine":source==="manual"||source==="plain"?"plain":"metadata-only";
 const m={...mail,subject:checks[0].text||"(Objet masqué)",sender:checks[1].text,address:checks[2].text,preview:state==="quarantine"?"":checks[3].text,security:{version:1,state,flags}};
 m.category=state==="quarantine"?"À vérifier — sécurité":classifyMail({...m,preview:state==="plain"?m.preview:""});
 return m;
}
// Only internal, persisted metadata marks a body as inspected plaintext. Legacy provider
// snippets are metadata-only until reread; they never supply body text to an agent.
export function secureStoredMail(mail){return secureMail(mail,{source:mail.manual?"manual":mail.security?.version===1&&mail.security.state==="plain"?"plain":"preview"});}
export function agentMailView(mail){
 const source=mail.manual?"manual":mail.security?.version===1&&mail.security.state==="plain"?"plain":"preview";
 const m=secureMail(mail,{source});
 return {id:m.id,provider:m.provider,manual:m.manual,received:m.received,linkedJob:m.linkedJob,category:m.category,subject:m.security.state==="quarantine"?"":m.subject,sender:m.security.state==="quarantine"?"":m.sender,preview:m.security.state==="plain"?m.preview:"",security:m.security};
}
export function safeMailMatches(mail,jobs){const m=agentMailView(mail);return m.security.state==="quarantine"?[]:matchMail(m,jobs);}
export function requireSafeReply(mail){const m=agentMailView(mail);if(m.security.state==="quarantine")throw Object.assign(Error("Message en quarantaine : vérifie-le dans ta messagerie. Aucun brouillon ni envoi automatique."),{status:403});return m;}
