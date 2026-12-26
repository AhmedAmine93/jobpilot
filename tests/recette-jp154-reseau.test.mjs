// Recette JP-154 : écoute locale par défaut, ouverture réseau refusée hors configuration prévue.
import test from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import os from "node:os";
import { startServer } from "./helpers/server.mjs";
import { privateBind } from "../lib/mobile-server.mjs";

const connects = (host, port) =>
  new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const done = (value) => {
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(1500, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });

test("JP-154 : par défaut le serveur n'est joignable que par la boucle locale", async (t) => {
  const server = await startServer();
  t.after(server.stop);
  assert.equal(await connects("localhost", server.port), true);
  const lan = Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i.family === "IPv4" && !i.internal);
  for (const { address } of lan) assert.equal(await connects(address, server.port), false, address);
});

test("JP-154 : écoute ouverte ou adresse arbitraire refusée au démarrage", async () => {
  for (const bind of ["0.0.0.0", "192.168.1.10", "::", "example.com"])
    await assert.rejects(startServer({ JOBPILOT_BIND: bind, JOBPILOT_CONTAINER: "0" }), bind);
});

test("JP-154 : l'écoute mobile n'accepte que des adresses IPv4 privées", () => {
  for (const ip of ["10.0.0.2", "172.16.4.1", "192.168.1.20"]) assert.equal(privateBind(ip), true, ip);
  for (const ip of ["0.0.0.0", "8.8.8.8", "172.32.0.1", "::", "exemple.invalid", "", "192.168.1.999"])
    assert.equal(privateBind(ip), false, ip);
});
