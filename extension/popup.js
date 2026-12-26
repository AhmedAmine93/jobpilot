const $=id=>document.getElementById(id),status=s=>$("status").textContent=s;
let prepared=null,used=false;
// Sites dont les conditions n'interdisent pas cette lecture (registre du 26/12/2026). LinkedIn, HelloWork, Welcome to the
// Jungle et Indeed l'interdisent : ne pas les remettre sans accord écrit.
const ALLOWED=["francetravail.fr","jobs.lever.co","jobs.eu.lever.co","boards.greenhouse.io","job-boards.greenhouse.io","job-boards.eu.greenhouse.io"];
async function tab(){
 if(!$("consent").checked)throw Error("Confirme l'autorisation du portail.");
 const [t]=await chrome.tabs.query({active:true,currentWindow:true});const u=new URL(t.url);
 if(u.protocol!=="https:"||!ALLOWED.some(h=>u.hostname===h||u.hostname.endsWith("."+h)))throw Error("Ce site n'autorise pas les extensions, ou ses conditions n'ont pas été vérifiées. Copie le texte de l'annonce et colle-le dans JobPilot.");
 return t;
}
async function run(func,args=[]){const t=await tab();const r=await chrome.scripting.executeScript({target:{tabId:t.id},func,args});return {tabId:t.id,url:t.url,result:r[0]?.result};}
function readOffer(){const main=document.querySelector("main")||document.body;return {title:document.querySelector("h1")?.innerText?.trim()||"",company:"",url:location.href,description:main.innerText.slice(0,40000),source:"Import navigateur manuel",category:"Autres métiers"};}
function findFields(values,operation,expected){
 const labels={givenName:/^(given-name|first.?name|prenom|prénom)$/i,familyName:/^(family-name|last.?name|nom)$/i,email:/^(email|e-mail|courriel)$/i,tel:/^(tel|telephone|téléphone|phone)$/i};
 const visible=e=>e.getClientRects().length>0&&!e.readOnly&&!e.disabled&&e.type!=="hidden";
 if(document.querySelector('iframe[src*="captcha"],.g-recaptcha,.h-captcha,[data-sitekey]'))return {blocked:"CAPTCHA détecté. Reste en mode manuel."};
 const entries=[...document.querySelectorAll("input")].flatMap((e,i)=>{if(!visible(e)||!["text","email","tel"].includes(e.type)||e.value.trim())return [];const identifiers=[e.autocomplete,e.name,e.id,...[...(e.labels||[])].map(x=>x.textContent.trim())];const key=Object.keys(labels).find(k=>identifiers.some(s=>labels[k].test(s)));if(!key||!values[key])return [];return [{i,key,value:values[key],name:e.name,element:e}];}).slice(0,12);
 const publicRows=entries.map(({element,...r})=>r);
 if(operation==="preview")return {rows:publicRows};
 if(JSON.stringify(publicRows)!==JSON.stringify(expected))return {blocked:"Formulaire ou valeurs modifiés. Recommence la prévisualisation."};
 for(const r of entries){const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set;setter.call(r.element,r.value);r.element.dispatchEvent(new Event("input",{bubbles:true}));r.element.dispatchEvent(new Event("change",{bubbles:true}));}
 return {filled:entries.length};
}
const values=()=>({givenName:$("first").value.trim().slice(0,100),familyName:$("last").value.trim().slice(0,100),email:$("email").value.trim().slice(0,250),tel:$("phone").value.trim().slice(0,40)});
function on(id,fn){$(id).addEventListener("click",()=>fn().catch(e=>status(e.message)));}
on("capture",async()=>{const {result}=await run(readOffer);$("offer").value=JSON.stringify(result,null,2);status("Complète entreprise, titre et description avant export.");});
on("save",async()=>{await tab();const j=JSON.parse($("offer").value);if(!j.title?.trim()||!j.company?.trim())throw Error("Titre et entreprise requis.");const a=document.createElement("a"),u=URL.createObjectURL(new Blob([JSON.stringify([j],null,2)],{type:"application/json"}));a.href=u;a.download="jobpilot-annonce.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);});
on("preview",async()=>{const v=values(),p=await run(findFields,[v,"preview",null]);if(p.result.blocked)throw Error(p.result.blocked);prepared={...p,values:v};used=false;$("confirm").checked=false;$("fill").disabled=!p.result.rows.length;$("fields").textContent=p.result.rows.map(r=>r.key+" : "+r.value).join("\n")||"Aucun champ autorisé reconnu.";});
on("fill",async()=>{if(!prepared||used||!$("confirm").checked||JSON.stringify(values())!==JSON.stringify(prepared.values))throw Error("Reviens à la prévisualisation et confirme.");const t=await tab();if(t.id!==prepared.tabId||t.url!==prepared.url)throw Error("Onglet modifié.");used=true;$("fill").disabled=true;const r=await run(findFields,[prepared.values,"fill",prepared.result.rows]);if(r.result.blocked)throw Error(r.result.blocked);status(r.result.filled+" champs complétés, vérifie le formulaire. Aucun dépôt effectué.");});
