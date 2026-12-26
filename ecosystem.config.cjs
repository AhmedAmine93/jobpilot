// Un seul processus possède la base : ni cluster, ni rechargement à chaud.
module.exports = {
  apps: [
    {
      name: "jobpilot",
      script: "server.mjs",
      cwd: __dirname,
      instances: 1,
      exec_mode: "fork",
      watch: false,
      // Pas de sonde PM2 injectée dans le processus : elle retiendrait une erreur de démarrage et la recopierait.
      pmx: false,
      // Un arrêt demandé dans l'application (code 90) reste un arrêt. Une panne ou un processus tué relance, de moins
      // en moins vite, cinq fois au plus.
      autorestart: true,
      stop_exit_codes: [90],
      exp_backoff_restart_delay: 1000,
      max_restarts: 5,
      min_uptime: "60s",
      // Plus long que l'attente maximale de la tâche en cours (réglage « Battement et arrêts », 120 s au plus).
      kill_timeout: 125000,
      // Les lignes sont déjà du JSON daté : PM2 n'y ajoute rien.
      time: false,
      merge_logs: true,
      env: {
        NODE_ENV: "production",
        JOBPILOT_STOP_CODE: "90",
        JOBPILOT_BIND: "localhost",
        JOBPILOT_METRICS: "1",
        JOBPILOT_METRICS_BIND: "127.0.0.1",
      },
    },
  ],
};
