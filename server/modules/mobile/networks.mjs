import dgram from "node:dgram";
import os from "node:os";
import { privateBind } from "../../../lib/mobile-server.mjs";

const VIRTUAL = /vethernet|virtualbox|vmware|hyper-v|wsl|docker|br-|vbox|bluetooth|loopback/i;
const VPN = /tailscale|wireguard|zerotier|vpn|tun|utun/i;
const shared = (address) => {
  const [a, b] = address.split(".").map(Number);
  return a === 100 && b >= 64 && b <= 127;
};
/** Adresse que ce PC utilise pour sortir, d'après sa table de routage. Aucun paquet n'est envoyé. */
function routed() {
  return new Promise((resolve) => {
    const probe = dgram.createSocket("udp4");
    const end = (value) => {
      probe.close();
      resolve(value);
    };
    probe.once("error", () => end(null));
    // 192.0.2.1 : adresse réservée à la documentation, jamais attribuée.
    probe.connect(9, "192.0.2.1", () => end(probe.address().address));
  });
}
/** Cartes de ce PC, la plus utile d'abord : Wi-Fi ou câble, puis VPN privé, puis réseaux virtuels. */
export function rankNetworks(cards, main = null) {
  return Object.entries(cards)
    .flatMap(([name, list]) => list.map((i) => ({ ...i, name })))
    .filter((i) => i.family === "IPv4" && !i.internal && privateBind(i.address))
    .map(({ address, name }) => {
      const kind = VPN.test(name) || shared(address) ? "vpn" : VIRTUAL.test(name) ? "virtual" : "local";
      return { address, name, kind, main: address === main };
    })
    .sort((a, b) => rank(a) - rank(b))
    .map((n, i) => ({ ...n, recommended: i === 0 && n.kind !== "virtual" }));
}
const rank = (n) => ({ local: 0, vpn: 10, virtual: 20 })[n.kind] - (n.main ? 5 : 0);

export async function networks() {
  let cards = {};
  try {
    cards = os.networkInterfaces();
  } catch {
    // Système qui ne donne pas ses cartes : la liste reste vide, l'adresse se saisit à la main.
  }
  return rankNetworks(cards, await routed().catch(() => null));
}
