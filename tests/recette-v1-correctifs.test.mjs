import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { publicationCollector } from "../server/modules/watch/publications.mjs";
import { recruiterWatch } from "../lib/recruiter-watch.mjs";
import { fetchPublicFeed, fetchPublicPage } from "../lib/public-feeds.mjs";
import { SOURCE_REGISTRY } from "../lib/recruitment-tools.mjs";

test("JP-018 : pages, flux et anciennes sources interdits avant tout accès réseau", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  let calls = 0;
  const network = async () => {
    calls++;
    throw Error("aucun réseau attendu");
  };
  const watcher = recruiterWatch(db, {
    seal: JSON.stringify,
    unseal: JSON.parse,
    fetchFeed: network,
  });
  const pages = publicationCollector(db, {
    external: true,
    watcher,
    activity: { emit() {} },
    open: network,
  });
  const page = {
    platform: "careers",
    company: "Exemple",
    authorized: true,
    auto: true,
  };
  const feed = { company: "Exemple", confirmAuthorized: true, auto: true };
  const urls = [
    ...SOURCE_REGISTRY.filter((s) => !s.automatic).map((s) => s.url),
    "https://emploi.indeed.com./jobs",
    "https://mastodon.social/jobs",
    "https://piaille.fr/jobs",
    "https://facebook.com/jobs",
  ];
  for (const url of urls) {
    assert.throws(() => pages.add("p", { ...page, url }), { status: 403 }, url);
    assert.throws(
      () => watcher.addFeed("p", { ...feed, url }),
      { status: 403 },
      url,
    );
    await assert.rejects(fetchPublicPage(new URL(url), { resolve: network }), {
      status: 403,
    });
    await assert.rejects(fetchPublicFeed(url, { resolve: network }), {
      status: 403,
    });
  }
  const url = "https://entreprise.example/jobs";
  pages.add("p", { ...page, url });
  watcher.addFeed("p", { ...feed, url });
  db.prepare("UPDATE watch_publication_sources SET url=?").run(
    "https://www.apec.fr/jobs",
  );
  db.prepare("UPDATE recruiter_feeds SET payload=?").run(
    JSON.stringify({ url: "https://www.hellowork.com/rss" }),
  );
  await pages.collect("p", true);
  await watcher.collect("p", true);
  assert.equal(
    db.prepare("SELECT last_state FROM recruiter_feeds").get().last_state,
    "blocked",
  );
  assert.equal(calls, 0);
});
