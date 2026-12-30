// Canal HTTPS du téléphone : fermé par défaut, ouvert depuis l'écran Compagnon ou par JOBPILOT_MOBILE, sans redémarrer.
const OFF = "Canal mobile fermé. Crée le certificat, puis ouvre le canal.";

/** `config()` rend l'adresse et les clés TLS, ou null ; `build(config)` crée le serveur sans l'ouvrir. */
export function mobileChannel({ wanted, config, build }) {
  let live = null,
    problem = null;
  function close() {
    const { server } = live ?? {};
    live = null;
    server?.close();
    server?.closeAllConnections();
  }
  function open() {
    close();
    problem = null;
    if (!wanted()) return;
    try {
      const found = config();
      if (!found) return;
      live = build(found);
      live.listen();
    } catch {
      problem = "Configuration HTTPS invalide : crée le certificat ci-dessous ou vérifie les fichiers TLS.";
    }
  }
  return {
    open,
    close,
    renew: (keys) => live?.renew(keys),
    status: () =>
      live?.status() ?? {
        enabled: false,
        configured: wanted(),
        origin: null,
        error: problem ?? (wanted() ? null : OFF),
      },
  };
}
