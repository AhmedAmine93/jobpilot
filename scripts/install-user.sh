#!/bin/sh
# Install an already reviewed and extracted portable source package, no dependency install.
set -eu
source_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
target="${HOME}/.local/share/jobpilot-dev"
if [ -e "$target" ]; then echo "Installation existante : sauvegarde et mise à jour manuelle requises."; exit 1; fi
if [ ! -f "$source_dir/PACKAGE-MANIFEST.json" ]; then echo "Utilise un paquet source extrait et vérifié."; exit 1; fi
command -v node >/dev/null || { echo "Node.js 24+ requis."; exit 1; }
umask 077
mkdir -p "$(dirname "$target")"; mkdir "$target"
cp -R "$source_dir"/. "$target"/
printf 'Installé dans %s. Lancement manuel : cd "%s" && npm start\n' "$target" "$target"
