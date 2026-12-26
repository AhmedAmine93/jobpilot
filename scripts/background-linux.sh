#!/bin/sh
set -eu
name=jobpilot-local.service
unit="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user/$name"
case "${1:-status}" in
install)
  printf 'Autoriser le démarrage JobPilot dans la session utilisateur ? [oui/non] '
  read choice
  [ "$choice" = oui ] || exit 0
  node=$(command -v node)
  root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
  case "$root$node" in *\"*|*%*|*\\*) echo "Chemin non pris en charge"; exit 1;; esac
  mkdir -p "$(dirname "$unit")"
  printf '[Unit]\nDescription=JobPilot local\nStartLimitIntervalSec=600\nStartLimitBurst=5\n[Service]\nWorkingDirectory="%s"\nExecStart="%s" "%s/server.mjs"\nRestart=on-failure\nRestartSec=5\nTimeoutStopSec=125\n[Install]\nWantedBy=default.target\n' "$root" "$node" "$root" > "$unit"
  systemctl --user daemon-reload
  systemctl --user enable "$name"
  ;;
start|stop|status) systemctl --user "$1" "$name";;
remove) systemctl --user disable --now "$name"; rm -f "$unit"; systemctl --user daemon-reload;;
*) echo "install|start|stop|status|remove";exit 1;;
esac
