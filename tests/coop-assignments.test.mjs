import test from "node:test";
import assert from "node:assert/strict";
import {loadAssignments, parseCsv, validateAssignments, assertBranchPaths} from "../docs/coop/check-assignments.mjs";

const run = ({official, assignments, registry}) => validateAssignments(official, assignments, registry);
test("JP-298 : tous les IDs, preuves, critères historiques et responsables uniques", () => {
  const result = run(loadAssignments());
  assert.equal(result.official,348);
  assert.equal(result.proposed,17);
  assert.deepEqual(result.totals,{ChatGPT:132,"IA locale":216});
  assert.equal(result.activeClaims,4);
});
test("JP-298 : refuse doublon, suppression et altération historique", () => {
  let data=loadAssignments(); data.assignments[1].id=data.assignments[0].id;
  assert.throws(()=>run(data),/doublon/);
  data=loadAssignments();data.assignments.pop();
  assert.throws(()=>run(data),/Nombre/);
  data=loadAssignments();data.assignments[0].critere="modifié";
  assert.throws(()=>run(data),/historique/);
  data=loadAssignments();data.assignments[0].preuve="";
  assert.throws(()=>run(data),/preuve/);
});
test("JP-298 : refuse la collision de fichiers exacts ou d'arborescences et un pilote illégitime", () => {
  let data=loadAssignments();data.registry.claims[3].paths.push("lib/control-room.mjs");
  assert.throws(()=>run(data),/Collision/);
  data=loadAssignments();data.registry.claims[3].paths.push("docs/coop/**");
  assert.throws(()=>run(data),/Collision/);
  data=loadAssignments();data.registry.claims[0].owner="IA locale";
  data.registry.claims[0].reviewer="ChatGPT";
  assert.throws(()=>run(data),/non autorisée/);
});
test("JP-298 : CSV préserve guillemets, virgules et nouvelles lignes", () => {
  assert.deepEqual(parseCsv('a,b\r\n"un, deux","a ""b""\nc"\r\n'),[{a:"un, deux",b:'a "b"\nc'}]);
  assert.throws(()=>parseCsv('a,b\n"mal, fermé'),/non fermé/);
});

test("JP-298 : contrôler le diff d'une branche contre les réservations", () => {
  const {registry}=loadAssignments();
  const reporting=registry.claims.find(c=>c.id==="C-003").branch;
  const contract=registry.claims.find(c=>c.id==="C-002").branch;
  assert.equal(assertBranchPaths(registry,reporting,["lib/control-room.mjs"]),1);
  assert.equal(assertBranchPaths(registry,contract,["docs/coop/CONTRACTS_V1.md"]),1);
  assert.throws(()=>assertBranchPaths(registry,reporting,["server.mjs"]),/hors revendication/);
  assert.throws(()=>assertBranchPaths(registry,"inconnue",["lib/control-room.mjs"]),/sans revendication/);
  assert.throws(()=>assertBranchPaths(registry,"coop/local/JP-173-journaux",["lib/reporting-projection.mjs"]),/hors revendication/);
});
