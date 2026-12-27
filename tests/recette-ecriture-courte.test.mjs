// JP-123, JP-166 : un système plein peut n'écrire qu'une partie d'un bloc et répondre sans erreur.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { readBase, writeBase, writeDurably } from "../server/storage/sealed-file.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-court-"));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

/** Écrit au plus `room` octets en tout, comme un disque qui se remplit : réponse courte, puis ENOSPC. */
function smallDisk(t, room) {
  const real = fs.writeSync;
  t.mock.method(fs, "writeSync", (fd, data, offset = 0, length = data.length - offset, position = null) => {
    if (room <= 0) throw Object.assign(Error("ENOSPC: no space left on device, write"), { code: "ENOSPC" });
    const n = real(fd, data, offset, Math.min(length, room), position);
    room -= n;
    return n;
  });
}

test("un fichier privé tronqué par un disque plein ne remplace jamais l'ancien", (t) => {
  const file = path.join(dir, "cv.pdf"),
    old = randomBytes(5000);
  writeDurably(file, [old]);
  smallDisk(t, 6000);
  assert.throws(() => writeDurably(file, [Buffer.alloc(16), randomBytes(9000)]), { code: "ENOSPC" });
  assert.ok(fs.readFileSync(file).equals(old), "l'ancien contenu est intact");
  assert.deepEqual(fs.readdirSync(dir), ["cv.pdf"], "aucun reste");
});

test("la base chiffrée survit à un disque plein, quel que soit l'octet où il se remplit", (t) => {
  const file = path.join(dir, "jobpilot.base"),
    key = randomBytes(32),
    image = (fill) => {
      const bytes = Buffer.alloc(3 * 4096, fill);
      bytes.writeUInt16BE(4096, 16);
      return bytes;
    };
  writeBase(file, key, image(1));
  const size = fs.statSync(file).size;
  for (const room of [1, 40, size >> 1, size - 1]) {
    t.mock.restoreAll();
    smallDisk(t, room);
    assert.throws(() => writeBase(file, key, image(2)), { code: "ENOSPC" }, room + " octets libres");
    t.mock.restoreAll();
    assert.ok(readBase(file, key).image.equals(image(1)), room + " octets libres");
  }
  smallDisk(t, size);
  writeBase(file, key, image(2));
  assert.ok(readBase(file, key).image.equals(image(2)));
});
