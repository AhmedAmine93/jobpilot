#!/usr/bin/env bash
# Ouvre un trousseau Linux temporaire, puis lance la commande donnée. Le vrai trousseau n'est jamais touché.
set -euo pipefail
HOME="$(mktemp -d)"
export HOME
trap 'rm -rf "$HOME"' EXIT
# shellcheck disable=SC2016  # évalué dans la session ouverte juste après
exec_in_session='eval "$(printf "phrase-fictive" | gnome-keyring-daemon --unlock --components=secrets 2>/dev/null)"; sleep 1; "$@"'
dbus-run-session -- bash -c "$exec_in_session" keyring "$@"
