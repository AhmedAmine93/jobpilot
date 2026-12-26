// Recette JP-154 (refus HTTP) et JP-167 (entrées hostiles), sur toutes les routes connues.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { ROUTE_TEMPLATES } from "../lib/route-templates.mjs";
import { openData, startServer } from "./helpers/server.mjs";

const local = ROUTE_TEMPLATES.filter((t) => t.startsWith("/api") && !t.startsWith("/api/v1"));
const concrete = (template, id = "inconnu-1") => template.replaceAll(":id", id);
const noLeak = (server, res, label) => {
  assert.ok(!res.text.includes(server.dir), label + " : chemin local divulgué");
  assert.doesNotMatch(res.text, /\n\s+at |node:internal|SQLITE_|sqlite3|TypeError|ReferenceError/, label);
};

test(
  "JP-154 : origine, CSRF, hôte, méthode et taille refusés sur chaque route, sans aucune mutation",
  { timeout: 120000 },
  async () => {
    const server = await startServer({ JOBPILOT_API_PER_MINUTE: "600000" });
    try {
      const before = server.snapshot();
      for (const template of local) {
        const url = concrete(template);
        for (const method of ["POST", "PATCH", "DELETE"]) {
          for (const headers of [
            { "X-Jobpilot-CSRF": "faux" },
            { "X-Jobpilot-CSRF": "" },
            { Origin: "https://attaquant.example" },
            { Origin: "" },
            { Host: "attaquant.example" },
            { "Sec-Fetch-Site": "cross-site" },
          ]) {
            const res = await server.call(method, url, { headers, body: { confirm: true } });
            assert.equal(res.status, 403, method + " " + url + " " + JSON.stringify(headers));
            noLeak(server, res, url);
          }
        }
        for (const method of ["PUT", "OPTIONS", "TRACE"])
          assert.equal((await server.call(method, url)).status, 405, method + " " + url);
      }
      const large = await server
        .call("POST", "/api/jobs/import", { headers: { "Content-Length": "7000000" }, raw: "{}" })
        .catch((e) => e);
      assert.ok(large.status === 413 || ["ECONNRESET", "EPIPE"].includes(large.code));
      assert.deepEqual(server.snapshot(), before);
      // Des milliers de refus ne remplissent pas un journal qui ne s'efface jamais.
      const db = openData(server.dir);
      const { n } = db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE state='refused'").get();
      db.close();
      assert.ok(n >= 200 && n < 600, n + " refus tracés");
    } finally {
      await server.stop();
    }
  },
);

test(
  "JP-167 : JSON invalide, types inattendus, injections et pagination : refus sûr, sans erreur interne ni modification",
  { timeout: 180000 },
  async () => {
    const server = await startServer({ JOBPILOT_API_PER_MINUTE: "600000" });
    try {
      await server.call("GET", "/api/backup"); // Choisit le mot de passe local avant la photo des données.
      const before = server.snapshot();
      const hostile = [
        "'; DROP TABLE jobs;--",
        "<script>alert(1)</script>",
        "../../../../etc/passwd",
        "\u0000",
        "é".repeat(150),
        "-1",
        "9e999",
      ];
      const bodies = [
        "{faux",
        "[]",
        "null",
        "42",
        '"texte"',
        '{"__proto__":{"a":1}}',
        JSON.stringify({
          id: hostile[0],
          profileId: hostile[2],
          jobId: hostile[1],
          confirm: "oui",
          expectedVersion: "1",
        }),
        JSON.stringify({ id: [], profileId: {}, confirm: 1, text: 12, jobs: "x" }),
      ];
      const failures = [];
      const check = (res, label) => {
        noLeak(server, res, label);
        const upstream = res.status === 502 && label.includes('/api/inference/models {"');
        if (res.status >= 500 && res.status !== 503 && !upstream) failures.push(label + " → " + res.status);
      };
      for (const template of local) {
        const url = concrete(template);
        for (const raw of bodies) {
          for (const method of ["POST", "PATCH", "DELETE"])
            check(
              await server
                .call(method, url, { raw })
                .catch((e) =>
                  assert.fail(
                    method + " " + url + " " + raw.slice(0, 60) + " : " + e.code + "\n" + server.output().slice(-1500),
                  ),
                ),
              method + " " + url + " " + raw.slice(0, 40),
            );
        }
        for (const value of hostile) {
          const id = encodeURIComponent(value);
          check(
            await server.call(
              "GET",
              concrete(template, id) + "?profileId=" + id + "&limit=" + id + "&after=" + id + "&before=" + id,
            ),
            "GET " + template + " " + value.slice(0, 20),
          );
        }
        check(await server.call("GET", concrete(template, "%E0%A4%A")), "GET " + template + " mal encodée");
      }
      assert.deepEqual([...new Set(failures)], []);
      const after = server.snapshot();
      assert.deepEqual(
        Object.keys(after).filter((name) => after[name] !== before[name]),
        [],
        "tables modifiées",
      );
      assert.equal((await server.call("GET", "/api/bootstrap")).status, 200);
    } finally {
      await server.stop();
    }
  },
);

test("JP-167 : un texte hostile enregistré est servi comme donnée et échappé par l'interface", async (t) => {
  const server = await startServer({ JOBPILOT_API_PER_MINUTE: "600000" });
  t.after(server.stop);
  const title = "<img src=x onerror=alert(1)>";
  const created = await server.call("POST", "/api/jobs", {
    body: {
      title,
      company: "Entreprise fictive",
      description: "SQL",
      category: "Support / SI",
      url: "https://example.invalid/x",
    },
  });
  assert.ok(created.status < 300, created.text);
  const api = await server.call("GET", "/api/bootstrap");
  assert.ok(api.data.jobs.some((job) => job.title === title));
  assert.match(api.headers["content-type"], /application\/json/);
  assert.equal(api.headers["x-content-type-options"], "nosniff");
  const page = await server.call("GET", "/");
  assert.match(page.headers["content-security-policy"], /script-src 'self'(;|$)/);
  const source = fs.readFileSync(new URL("../public/app.mjs", import.meta.url), "utf8");
  const escape = Function("return " + source.match(/^const esc=(.*);\r?$/m)[1])();
  assert.equal(escape(title), "&lt;img src=x onerror=alert(1)&gt;");
  // Un seul point d'écriture de HTML, qui nettoie l'arbre avant de l'afficher ; le navigateur refuse tout autre chemin.
  assert.match(page.headers["content-security-policy"], /require-trusted-types-for 'script'/);
  for (const name of fs.readdirSync(new URL("../public", import.meta.url)).filter((f) => f.endsWith(".mjs"))) {
    const text = fs.readFileSync(new URL("../public/" + name, import.meta.url), "utf8");
    assert.doesNotMatch(text, /\.(?:inner|outer)HTML\s*=|insertAdjacentHTML|document\.write|\bon[a-z]+=['"\\]/, name);
    if (name !== "mount.mjs") assert.doesNotMatch(text, /DOMParser|createPolicy/, name);
  }
});
