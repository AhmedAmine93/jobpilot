#!/usr/bin/env bash
# Ouvre un trousseau Linux temporaire, puis lance la commande donnée. Le vrai trousseau n'est jamais touché.
set -euo pipefail
export HOME="$(mktemp -d)"
trap 'rm -rf "$HOME"' EXIT
exec_in_session='eval "$(printf "phrase-fictive" | gnome-keyring-daemon --unlock --components=secrets 2>/dev/null)"; sleep 1; "$@"'
dbus-run-session -- bash -c "$exec_in_session" keyring "$@"
