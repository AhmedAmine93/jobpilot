// Recette JPC-007 : ce que montrent les tableaux de bord et les alertes existe vraiment, et ne nomme personne.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { renderMetrics } from "../lib/metrics.mjs";
import { INCIDENT_CODES } from "../lib/ops-runtime.mjs";
import { startServer } from "./helpers/server.mjs";

const read = (name) => fs.readFileSync(new URL("../" + name, import.meta.url), "utf8");
const names = (text) => new Set([...text.matchAll(/\bjobpilot_[a-z0-9_]+/g)].map((m) => m[0]));
const dashboard = JSON.parse(read("infra/grafana/dashboards/jobpilot.json"));
const alerts = read("infra/prometheus/alerts.yml");

test("JPC-007 : chaque courbe et chaque alerte repose sur une mesure publiée par l'application", async (t) => {
  const s = await startServer({ JOBPILOT_METRICS: "1", JOBPILOT_METRICS_PORT: "19471" });
  t.after(s.stop);
  const text = await (await fetch("http://127.0.0.1:19471/metrics")).text();
  // Certaines mesures n'existent qu'après un premier appel, une sauvegarde ou une tâche.
  const source = read("lib/metrics.mjs");
  const known = (name) => {
    const short = name.replace(/^jobpilot_/, "").replace(/_(?:bucket|sum|count)$/, "");
    return text.includes(name) || source.includes('"' + short + '"');
  };
  const used = names(
    JSON.stringify(dashboard.panels.map((p) => p.targets)) + alerts.replace(/^.*(?:summary|action):.*$/gm, ""),
  );
  assert.ok(used.size > 20);
  for (const name of used) assert.ok(known(name), name);
  for (const panel of dashboard.panels) assert.ok(panel.title && panel.targets.length, "tableau sans requête");
});

test("JPC-007 : chaque alerte a une gravité, un incident connu et une procédure écrite", () => {
  const rules = alerts.split(/\n {6}- alert: /).slice(1),
    books = read("docs/RUNBOOKS.md");
  assert.ok(rules.length >= 10);
  for (const rule of rules) {
    const name = rule.split("\n")[0];
    assert.match(rule, /severity: (?:critical|warning)/, name);
    const incident = rule.match(/incident: (\w+)/)?.[1];
    if (incident) assert.ok(INCIDENT_CODES.includes(incident), name + " " + incident);
    const title = rule.match(/docs\/RUNBOOKS\.md, « (.+?) »/)?.[1];
    assert.ok(title && books.includes("## " + title), name + " : procédure « " + title + " »");
  }
});

test("JPC-007 : les mesures ne contiennent que des nombres et des étiquettes de listes fermées", () => {
  const text = renderMetrics({
    queue: { queued: 2 },
    egress: [{ destination: "Google", calls: 3, refused: 0 }],
    openIncidents: 1,
  });
  for (const line of text.split("\n").filter((l) => l && !l.startsWith("#")))
    assert.match(line, /^jobpilot_[a-z0-9_]+(?:\{[a-z]+="[\wÀ-ÿ .+-]+"(?:,[a-z]+="[\w .+-]+")*\})? -?[\d.e+-]+$/, line);
  const compose = read("compose.yaml");
  assert.match(compose, /storage\.tsdb\.retention\.time=7d/, "mesures gardées sept jours");
  assert.match(compose, /max-size/, "journaux de conteneurs bornés");
  assert.doesNotMatch(compose, /^\s*- "?(?!127\.0\.0\.1:)\d+:\d+"?\s*$/m, "aucun port ouvert au réseau");
});
