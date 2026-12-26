#!/usr/bin/env bash
# Préproduction : service sain, données conservées après un redémarrage, version cassée repérée puis annulée.
set -euo pipefail
k() { kubectl -n jobpilot-staging "$@"; }
dans() { k exec deployment/jobpilot -- node -e "$1"; }
sain='fetch("http://127.0.0.1:4375/healthz").then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))'

dans "$sain"
dans 'fetch("http://127.0.0.1:4375/app/").then(r=>process.exit(r.ok?0:1))'
echo "ok    service sain, interface Angular servie"

# Une offre fictive, écrite par l'API puis relue après remplacement du conteneur.
dans '
const o="http://localhost:4375",h={Origin:o,"Content-Type":"application/json"};
(async()=>{const b=await (await fetch(o+"/api/bootstrap")).json();
const r=await fetch(o+"/api/jobs",{method:"POST",headers:{...h,"X-Jobpilot-CSRF":b.csrf},body:JSON.stringify({title:"Offre fictive",company:"Fictif",category:"Support / SI",description:"SQL"})});
if(!r.ok)throw Error(String(r.status));})().catch(e=>{console.error(e);process.exit(1)});'
compte='fetch("http://localhost:4375/api/bootstrap").then(r=>r.json()).then(b=>process.exit(b.jobs.length===1?0:1))'
k rollout restart deployment/jobpilot
k rollout status deployment/jobpilot --timeout=180s
dans "$compte"
echo "ok    données conservées après remplacement du conteneur"

for _ in $(seq 1 40); do
  if k exec deployment/prometheus -- wget -qO- 'http://127.0.0.1:9090/api/v1/query?query=up' | grep -q '"1"'; then collecte=ok; break; fi
  sleep 3
done
test "${collecte:-}" = ok
echo "ok    Prometheus collecte JobPilot à travers les règles réseau"
if k exec deployment/redis -- wget -qO- -T 5 http://jobpilot:4375/healthz; then echo "Redis ne devrait pas joindre JobPilot"; exit 1; fi
echo "ok    un service non autorisé ne joint pas JobPilot"

k set image deployment/jobpilot jobpilot=jobpilot-local:inexistante
if k rollout status deployment/jobpilot --timeout=40s; then echo "La version cassée ne devrait pas démarrer"; exit 1; fi
k rollout undo deployment/jobpilot
k rollout status deployment/jobpilot --timeout=180s
dans "$sain"
dans "$compte"
echo "ok    version cassée repérée, retour arrière réussi, données intactes"
