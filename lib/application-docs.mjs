import {createCvPdf} from "./cv-pdf.mjs";
import {normalize} from "../public/core.mjs";
function invalid(message,status=400){throw Object.assign(Error(message),{status});}
export function versionAttachment(version,jobId){
 if(!version||version.job_id!==jobId)invalid("Cette version du CV ne correspond pas à cette offre.",404);
 let pdf;try{pdf=createCvPdf(version.text);}catch(e){invalid(e.message);}
 if(pdf.length>3*1024*1024)invalid("Le CV PDF dépasse 3 Mo.");
 const name=(normalize(version.label).replace(/ /g,"_").replace(/[^a-z0-9_-]/g,"").slice(0,100)||"cv")+".pdf";
 return {"@odata.type":"#microsoft.graph.fileAttachment",name,contentType:"application/pdf",contentBytes:pdf.toString("base64")};
}
