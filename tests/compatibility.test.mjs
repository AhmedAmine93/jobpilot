import assert from "node:assert/strict";
import test from "node:test";
import { analyze } from "../public/core.mjs";
import { createCompatibility } from "../server/modules/overview/compatibility.mjs";

test("Indice en mémoire : toujours égal au calcul direct après un changement d'offre ou de CV", () => {
  const compatibility = createCompatibility();
  const check = (jobs, cv) =>
    assert.deepEqual(
      compatibility(jobs, cv).map((j) => j.index),
      jobs.map((j) => analyze(j, cv).index),
    );
  const a = { id: "a", title: "DBA Oracle", description: "Oracle, SQL", experience: "2 ans" };
  const b = { id: "b", title: "Support", description: "Linux", availability: "Consultable" };
  check([a, b], "Oracle SQL");
  check([a, b], "Oracle SQL");
  check([{ ...a, description: "Python" }, b], "Oracle SQL");
  check([a, b], "Linux");
  check([a, { ...b, availability: "Retirée présumée" }], "Linux");
  check([b], "Linux");
  check([a, b], "Oracle SQL");
});
