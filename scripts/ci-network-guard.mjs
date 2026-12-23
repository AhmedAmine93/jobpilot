// CI/test preload only: deny external global fetch (including redirects).
// This is an accidental-call guard, NOT an OS-level network sandbox.
const originalFetch = globalThis.fetch;
const loopback = new Set(["localhost", "127.0.0.1", "[::1]"]);
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (!["http:", "https:"].includes(url.protocol) || !loopback.has(url.hostname)) {
    throw new Error("CI: fetch externe interdit (utiliser une fixture)");
  }
  const redirect = init?.redirect ?? (input instanceof Request ? input.redirect : "follow");
  return originalFetch(input, {...init, redirect: redirect === "follow" ? "error" : redirect});
};
