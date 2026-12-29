// Carte graphique du PC : nom, marque et mémoire propre (VRAM), distincte de la RAM. Lecture seule, sans pilote ni envoi.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const MIB = 1048576;
export const vendorOf = (name) =>
  /nvidia|geforce|quadro|rtx|gtx|tesla/i.test(name) && !/radeon/i.test(name)
    ? "NVIDIA"
    : /amd|radeon|ati /i.test(name)
      ? "AMD"
      : /intel|iris|arc\b|uhd/i.test(name)
        ? "Intel"
        : /apple/i.test(name)
          ? "Apple"
          : "Autre";
const card = (name, vramMiB, shared = false) => ({ name: name.slice(0, 120), vendor: vendorOf(name), vramMiB, shared });

/**
 * Registre de Windows (`reg query`). Le chiffre courant (AdapterRAM) plafonne à 4 Go ; `qwMemorySize` donne la vraie
 * taille : 16 Go pour une RX 6900 XT.
 */
export function parseWindowsRegistry(text) {
  const cards = [];
  let entry = null;
  const flush = () => {
    if (entry?.name && !/basic display|remote|virtual|parsec|meta /i.test(entry.name))
      cards.push(card(entry.name, entry.vram ?? null, !entry.vram));
  };
  for (const line of String(text).split(/\r?\n/)) {
    if (/^HKEY_/i.test(line)) {
      flush();
      entry = {};
      continue;
    }
    const [, key, value] = line.match(/^\s+(DriverDesc|HardwareInformation\.qwMemorySize)\s+REG_\w+\s+(.+?)\s*$/) ?? [];
    if (!entry || !key) continue;
    if (key === "DriverDesc") entry.name = value;
    else if (/^0x[0-9a-f]+$/i.test(value)) entry.vram = Math.round(Number(value) / MIB) || null;
  }
  flush();
  return cards.filter((c, i) => cards.findIndex((o) => o.name === c.name) === i);
}
export function parseNvidiaSmi(text) {
  return String(text)
    .split(/\r?\n/)
    .map((line) => line.match(/^(.+?),\s*(\d+)\s*(?:MiB)?$/))
    .filter(Boolean)
    .map(([, name, mib]) => card(/nvidia/i.test(name) ? name : "NVIDIA " + name, Number(mib)));
}
export function linuxCards(root = "/sys/class/drm") {
  const read = (file) => {
    try {
      return fs.readFileSync(file, "utf8").trim();
    } catch {
      return "";
    }
  };
  let names = [];
  try {
    names = fs.readdirSync(root).filter((n) => /^card\d+$/.test(n));
  } catch {
    return [];
  }
  const vendors = { "0x10de": "NVIDIA", "0x1002": "AMD Radeon", "0x8086": "Intel" };
  return names.flatMap((n) => {
    const device = path.join(root, n, "device"),
      vendor = vendors[read(path.join(device, "vendor"))];
    if (!vendor) return [];
    const total = Number(read(path.join(device, "mem_info_vram_total")));
    return [
      card(
        read(path.join(device, "product_name")) || vendor,
        total > 0 ? Math.round(total / MIB) : null,
        !total && vendor === "Intel",
      ),
    ];
  });
}
const run = (file, args) =>
  new Promise((resolve) =>
    execFile(file, args, { timeout: 5000, windowsHide: true, maxBuffer: 1e6 }, (error, stdout) =>
      resolve(error ? "" : stdout),
    ),
  );
const DISPLAY_CLASS = "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}";

export async function detectGpus({
  platform = os.platform(),
  arch = os.arch(),
  totalBytes = os.totalmem(),
  exec = run,
} = {}) {
  let cards = [];
  if (platform === "win32") cards = parseWindowsRegistry(await exec("reg", ["query", DISPLAY_CLASS, "/s"]));
  else if (platform === "linux") cards = linuxCards();
  else if (platform === "darwin" && arch === "arm64")
    cards = [card("Apple Silicon", Math.round((totalBytes * 0.7) / MIB), true)];
  if (!cards.length || cards.some((c) => c.vendor === "NVIDIA" && !c.vramMiB)) {
    const nvidia = parseNvidiaSmi(await exec("nvidia-smi", ["--query-gpu=name,memory.total", "--format=csv,noheader"]));
    if (nvidia.length) cards = [...cards.filter((c) => c.vendor !== "NVIDIA"), ...nvidia];
  }
  return cards.sort((a, b) => (b.vramMiB ?? 0) - (a.vramMiB ?? 0));
}

/** Relevé une fois au démarrage, relu au plus toutes les heures. Avant la première réponse : « inconnu », pas « absent ». */
export function gpuWatch({ detect = detectGpus, clock = Date.now } = {}) {
  let known = null,
    at = 0,
    pending = null;
  function refresh() {
    pending ??= detect()
      .then((cards) => ((known = cards), (at = clock())))
      .catch(() => ((known = []), (at = clock())))
      .finally(() => (pending = null));
    return pending;
  }
  refresh();
  return {
    cards() {
      if (known && clock() - at > 3600000) refresh();
      return known;
    },
    best: () => known?.[0] ?? null,
    ready: () => pending ?? Promise.resolve(),
  };
}
export const gpuLabel = (cards) =>
  cards === null
    ? "Lecture en cours"
    : cards.length
      ? cards
          .map(
            (c) =>
              c.name +
              (c.vramMiB
                ? " · " + Math.round((c.vramMiB / 1024) * 10) / 10 + (c.shared ? " Go partagés" : " Go de VRAM")
                : " · mémoire inconnue"),
          )
          .join(", ")
      : "Non détectée";
