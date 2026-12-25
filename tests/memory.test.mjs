import test from "node:test";
import assert from "node:assert/strict";
import {vmStatMiB} from "../lib/resource-policy.mjs";

test("mémoire macOS : pages libres, inactives et spéculatives",()=>{
 const sample="Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages free:                                 3200.\nPages active:                             200000.\nPages inactive:                            64000.\nPages speculative:                          1600.\n";
 assert.equal(vmStatMiB(sample),Math.floor((3200+64000+1600)*16384/1048576));
 assert.equal(vmStatMiB("sortie inattendue"),null);
});
