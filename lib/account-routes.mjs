import {assertHarmless} from "./antivirus.mjs";
// Isolated local PC route group. The browser never receives connector tokens or credentials.
export async function accountRoutes({p,req,res,u,accounts,profileId,body,response,beforeSend=()=>{},rememberReturn=()=>{},returnLocation=()=>"/#accounts"}){
 if(p==="/oauth/accounts/callback"&&req.method==="GET"){await accounts.callback(u.searchParams);res.writeHead(303,{Location:returnLocation(u.searchParams,"accounts"),"Referrer-Policy":"no-referrer","Cache-Control":"no-store"});res.end();return true;}
 if(!p.startsWith("/api/accounts"))return false;
 const send=(status,value)=>{response(res,status,value);return true;},m=req.method;
 if(p==="/api/accounts"){if(m==="GET")return send(200,{accounts:accounts.list(profileId)});if(m==="POST")return send(201,accounts.create(profileId,await body(req)));}
 const match=p.match(/^\/api\/accounts\/([a-f0-9-]{36})(?:\/([a-z-]+))?$/);
 if(!match)return send(404,{error:"Route compte inconnue."});const [,id,op]=match;
 if(!op&&m==="DELETE")return send(200,accounts.remove(profileId,id,await body(req)));
 if(op==="connect"&&m==="POST"){const started=accounts.connect(profileId,id,await body(req));rememberReturn(req,started.url);return send(200,started);}
 if(op==="auto"&&m==="POST")return send(200,accounts.configureAuto(profileId,id,await body(req)));
 if(op==="download"&&m==="POST"){const file=await accounts.download(profileId,id,await body(req));await assertHarmless(Buffer.from(file.base64,"base64"));return send(200,file);}
 if(op==="sync"&&m==="POST")return send(200,await accounts.sync(profileId,id,await body(req)));
 if(op==="reset"&&m==="POST")return send(200,accounts.resetCursor(profileId,id,await body(req)));
 if(op==="messages"&&m==="GET")return send(200,{messages:accounts.messages(profileId,id,u.searchParams.get("before"))});
 if(op==="files"&&m==="GET")return send(200,await accounts.files(profileId,id,u.searchParams.get("message")));
 if(op==="intents"&&m==="GET")return send(200,{intents:accounts.intents(profileId,id)});
 if(op==="prepare"&&m==="POST")return send(201,accounts.prepare(profileId,id,await body(req)));
 if(op==="execute"&&m==="POST"){const b=await body(req);beforeSend();return send(200,await accounts.execute(profileId,id,b.id,b));}
 return send(404,{error:"Action compte inconnue."});
}
