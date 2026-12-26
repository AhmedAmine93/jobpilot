// Test uniquement : note chaque hôte contacté par le processus, sans rien bloquer ni transmettre.
import dns from "node:dns";
import net from "node:net";

if (process.env.JOBPILOT_NETWORK_SPY === "1") {
  console.error("SPY actif");
  const connect = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function (...args) {
    const options = Array.isArray(args[0]) ? args[0][0] : args[0];
    if (options && typeof options === "object" && !options.path) console.error("SPY " + (options.host || "localhost"));
    return connect.apply(this, args);
  };
  const lookup = dns.lookup;
  dns.lookup = (name, ...rest) => {
    console.error("SPY " + name);
    return lookup(name, ...rest);
  };
}
