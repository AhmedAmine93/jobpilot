export function trackingCsv(rows){
 const fields=["title","company","category","status","date","interview","channel","profile","version","reason"];
 const quote=v=>'"'+String(v??"").replace(/^[\s\u0000-\u001f]*[=+@-]/,m=>"'"+m).replaceAll('"','""')+'"';
 return [fields.join(";"),...rows.map(r=>fields.map(k=>quote(r[k])).join(";"))].join("\r\n");
}

