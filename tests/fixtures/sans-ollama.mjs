// Aucun Ollama sur ce PC, même si la machine qui lance l'essai en a un.
const real = globalThis.fetch;
globalThis.fetch = (url, init) =>
  String(url).includes(":11434") ? Promise.reject(new TypeError("fetch failed")) : real(url, init);
