// Serialized by Playwright into the page; no Node references or external calls.
// Prefer explicit HTML JobPosting microdata, otherwise only labelled job fields.
export function readBrowserDocument(){
 const text=(e,max=40000)=>String(e?.innerText??e?.textContent??"").trim().slice(0,max);
 const value=(e,max=40000)=>String(e?.getAttribute("content")??e?.getAttribute("datetime")??text(e,max)).trim().slice(0,max);
 const unique=items=>{const values=[...new Set(items.filter(Boolean))];return values.length===1?values[0]:"";};
 const scoped=(root,prop)=>Array.from(root.querySelectorAll('[itemprop~="'+prop+'"]')).slice(0,20);
 const get=(root,prop,max)=>root?unique(scoped(root,prop).map(e=>value(e,max))):"";
 const visible=e=>{if(!e||!e.getClientRects().length)return false;const style=e.ownerDocument?.defaultView?.getComputedStyle(e);return !style||style.visibility!=="hidden"&&style.visibility!=="collapse"&&style.display!=="none";};
 const canonical=document.querySelector('link[rel="canonical"]')?.href||"";
 const nextLinks=Array.from(document.querySelectorAll('a[href],link[rel~="next"]')).slice(0,1000).filter(e=>{
  const rel=(e.getAttribute("rel")||"").split(/\s+/),label=(e.getAttribute("aria-label")||text(e,80)).trim();
  return rel.includes("next")||/^(?:page suivante|suivant(?:e)?|next(?: page)?)\s*[›»→]?$/i.test(label);
 }).map(e=>e.href);
 let domJob=null,domKind="",ambiguous=false;
 const roots=Array.from(document.querySelectorAll("[itemscope][itemtype]")).filter(e=>(e.getAttribute("itemtype")||"").split(/\s+/).some(t=>/^https?:\/\/schema\.org\/JobPosting\/?$/.test(t)));
 if(roots.length>1)ambiguous=true;
 if(roots.length===1){
  const root=roots[0],orgs=scoped(root,"hiringOrganization"),addresses=scoped(root,"jobLocation").slice(0,8).map(l=>{
   const a=scoped(l,"address")[0]||l;
   return {address:{addressLocality:get(a,"addressLocality",80),addressRegion:get(a,"addressRegion",80),postalCode:get(a,"postalCode",20),addressCountry:get(a,"addressCountry",60)}};
  });
  const org=orgs.length===1?get(orgs[0],"name",200)||value(orgs[0],200):"";
  const title=get(root,"title",300),description=get(root,"description",40000);
  if(title&&org&&description){
   domJob={title,hiringOrganization:{name:org},description,jobLocation:addresses,datePosted:get(root,"datePosted",50),validThrough:get(root,"validThrough",50),employmentType:get(root,"employmentType",100),jobLocationType:get(root,"jobLocationType",50),url:canonical};
   domKind="microdata";
  }
 }else if(!ambiguous){
  // No fallback from an arbitrary article or the entire body: require a single main,
  // a single visible title, a company explicitly labelled and a description section.
  const mains=Array.from(document.querySelectorAll('main,[role="main"]')).filter(visible);
  if(mains.length===1){
   const main=mains[0],h1=Array.from(main.querySelectorAll("h1")).filter(visible);
   const fields=new Map();
   const add=(a,b)=>{if(!visible(a)||!visible(b))return;const key=text(a,80).toLowerCase().replace(/\s*[:：]\s*$/,"").trim(),v=text(b,400);if(key&&v){const old=fields.get(key)||[];old.push(v);fields.set(key,old);}};
   for(const dt of Array.from(main.querySelectorAll("dt")).slice(0,100)){const dd=dt.nextElementSibling;if(dd?.tagName==="DD")add(dt,dd);}
   for(const tr of Array.from(main.querySelectorAll("tr")).slice(0,100)){const cells=Array.from(tr.children);if(cells.length===2&&cells[0].tagName==="TH"&&cells[1].tagName==="TD")add(cells[0],cells[1]);}
   const field=(...keys)=>unique(keys.flatMap(k=>fields.get(k)||[]));
   const headings=Array.from(main.querySelectorAll("h2,h3")).filter(e=>visible(e)&&/^(description du poste|description de l.offre|missions(?: du poste)?|job description)$/i.test(text(e,120)));
   let description="";
   if(headings.length===1){
    const heading=headings[0],parts=[];let el=heading.nextElementSibling;
    for(let i=0;el&&i<30&&!/^H[1-6]$/.test(el.tagName)&&!el.querySelector("h1,h2,h3");i++,el=el.nextElementSibling){if(visible(el))parts.push(text(el,4000));}
    description=parts.join("\n").trim().slice(0,40000);
   }
   const title=h1.length===1?text(h1[0],300):"",org=field("entreprise","employeur","société","company","employer");
   if(title&&org&&description){
    const date=field("date de publication","publication","date posted"),location=field("lieu","localisation","ville","location");
    domJob={title,hiringOrganization:{name:org},description,jobLocation:location?[{address:location}]:[],datePosted:/^\d{4}-\d{2}-\d{2}(?:T[\d:.]+Z)?$/.test(date)?date:"",employmentType:field("contrat","type de contrat","contract"),salaryText:field("salaire","rémunération","salary"),experienceText:field("expérience","expérience requise","experience"),url:canonical};
    domKind="labelled";
   }
  }
 }
 return {
  title:document.title.slice(0,300),body:(document.body?.innerText||"").slice(0,1800),
  links:Array.from(document.querySelectorAll("a[href]")).slice(0,1000).map(e=>e.href),
  next:unique(nextLinks),nextAmbiguous:new Set(nextLinks).size>1,
  jsonld:Array.from(document.querySelectorAll('script[type="application/ld+json"]')).slice(0,10).map(e=>e.textContent.slice(0,200001)),
  domJob,domKind,ambiguous
 };
}
