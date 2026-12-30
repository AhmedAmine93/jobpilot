// Explicitly authorized RSS/Atom publications. Bounded XML, no external entities,
// no redirects, pinned public IPv4 DNS result, no account/cookie access.
import { outgoing } from "./agent-runtime.mjs";
import { checkAutomaticSource } from "./source-policy.mjs";
import { quotaReached } from "./deferral.mjs";
import https from "node:https";
import dns from "node:dns/promises";
import net from "node:net";
export function publicIPv4(ip){
 if(net.isIP(ip)!==4)return false;const [a,b,c]=ip.split(".").map(Number);
 return !(a===0||a===10||a===127||a>=224||a===169&&b===254||a===100&&b>=64&&b<=127||a===172&&b>=16&&b<=31||a===192&&(b===168||b===0||b===2||b===88&&c===99)||a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113);
}
const decode=s=>s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/&(?:amp|lt|gt|quot|apos);/g,x=>({"&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"',"&apos;":"'"}[x]));
const tag=(s,t)=>decode((s.match(new RegExp("<"+t+"(?:\\s[^>]*)?>([\\s\\S]*?)</"+t+">","i"))||[])[1]||"").trim();
export function parsePublicFeed(xml){
 if(typeof xml!=="string"||xml.length>250000||/<!DOCTYPE|<!ENTITY/i.test(xml)||!/<(?:rss|feed)(?:\s|>)/i.test(xml))throw Error("Flux RSS/Atom non pris en charge.");
 const items=[...xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)].slice(0,20);
 return items.map(m=>{const s=m[2],atom=m[1].toLowerCase()==="entry";let url=tag(s,"link");if(atom){const links=[...s.matchAll(/<link\b([^>]*)\/?\s*>/gi)];const found=links.find(x=>!/\brel\s*=/.test(x[1])||/\brel\s*=\s*["']alternate["']/i.test(x[1]));url=found?decode((found[1].match(/\bhref\s*=\s*["']([^"']+)["']/i)||[])[1]||""):"";}
 const title=tag(s,"title"),summary=tag(s,atom?"summary":"description"),published=tag(s,atom?"published":"pubDate");return {url,title,summary,published:Number.isFinite(Date.parse(published))?new Date(published).toISOString():""};}).filter(m=>m.url&&m.title);
}
/**
 * Page d'un site choisi par l'utilisateur. L'adresse vérifiée est celle qui est utilisée : un changement DNS entre le
 * contrôle et la connexion n'a aucun effet. Les redirections sont rendues telles quelles, jamais suivies.
 */
export async function fetchPublicPage(u, { resolve = dns.resolve4, request = https.request, timeout = 12000 } = {}) {
  checkAutomaticSource(u);
  const ips = await resolve(u.hostname).catch(() => []);
  if (u.protocol !== "https:" || !ips.length || ips.some((ip) => !publicIPv4(ip)))
    throw Error("Destination privée ou inconnue.");
  const pass = outgoing("Page publique");
  return new Promise((done, reject) => {
    const refuse = () => {
      clearTimeout(timer);
      req.destroy();
      reject(pass.signal.aborted ? pass.signal.reason : Error("Page indisponible."));
    };
    pass.signal.addEventListener("abort", () => refuse(), { once: true });
    const options = {
      agent: false,
      family: 4,
      autoSelectFamily: false,
      lookup: (_host, o, back) => (o?.all ? back(null, [{ address: ips[0], family: 4 }]) : back(null, ips[0], 4)),
      headers: {
        Accept: "text/html,*/*;q=0.5",
        "Accept-Language": "fr",
        "User-Agent": "JobPilot/2.7 (public job search)",
      },
      rejectUnauthorized: true,
    };
    const req = request(u, options, (res) => {
      const chunks = [];
      let size = 0;
      res.on("data", (chunk) => {
        size += chunk.length;
        if (size > 3_000_000) return refuse();
        chunks.push(chunk);
      });
      res.on("error", refuse);
      res.on("end", () => {
        clearTimeout(timer);
        const type = res.headers["content-type"] || "text/html";
        done({
          status: res.statusCode,
          contentType: type,
          headers: { "content-type": type, "retry-after": res.headers["retry-after"] ?? "" },
          body: Buffer.concat(chunks),
        });
      });
    });
    const timer = setTimeout(refuse, timeout);
    req.on("error", refuse);
    req.end();
  }).finally(pass.done);
}
export async function fetchPublicFeed(raw,{resolve=dns.resolve4,request=https.request,timeout=8000}={}){
 const u=checkAutomaticSource(raw);if(u.protocol!=="https:"||u.port&&u.port!=="443"||u.username||u.password||net.isIP(u.hostname)||!u.hostname.includes(".")||/\.(?:local|test|internal|localhost)$/i.test(u.hostname))throw Error("Flux HTTPS public requis.");
 let timer;const ips=await Promise.race([resolve(u.hostname),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("DNS indisponible")),3000);})]).finally(()=>clearTimeout(timer));if(!ips.length||ips.some(ip=>!publicIPv4(ip)))throw Error("Destination privée ou non autorisée.");
 const pass=outgoing("Page publique");
 return new Promise((resolve,reject)=>{let done=false,bytes=0,chunks=[];const finish=(error,value)=>{if(done)return;done=true;clearTimeout(deadline);error?reject(pass.signal.aborted?pass.signal.reason:error instanceof Error&&error.status?error:Error("Flux indisponible ou non autorisé.")):resolve(value);};pass.signal.addEventListener("abort",()=>finish(pass.signal.reason),{once:true});
  const req=request(u,{agent:false,family:4,autoSelectFamily:false,lookup:(_host,opts,cb)=>opts?.all?cb(null,[{address:ips[0],family:4}]):cb(null,ips[0],4),headers:{Accept:"application/rss+xml, application/atom+xml, application/xml, text/xml","User-Agent":"JobPilot authorized feed reader"},rejectUnauthorized:true},res=>{if(res.statusCode!==200){res.destroy();return finish(res.statusCode===429?quotaReached("Flux : HTTP 429.",res.headers["retry-after"],{fallbackMs:24*3600000}):Object.assign(Error("Flux : HTTP "+res.statusCode),{status:res.statusCode}));}if(!/(?:xml|rss|atom)/i.test(res.headers["content-type"]||"")){res.destroy();return finish(true);}res.on("data",chunk=>{bytes+=chunk.length;if(bytes>250000){res.destroy();finish(true);}else chunks.push(chunk);});res.on("end",()=>{try{finish(false,parsePublicFeed(Buffer.concat(chunks).toString("utf8")));}catch{finish(true);}});res.on("error",()=>finish(true));});const deadline=setTimeout(()=>{req.destroy();finish(true);},timeout);req.on("error",()=>finish(true));req.end();
 }).finally(pass.done);
}
