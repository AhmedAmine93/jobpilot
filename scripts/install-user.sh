#!/bin/sh
# Copie dans le dossier du compte un paquet déjà extrait et vérifié. N'installe aucune dépendance, ne remplace rien.
set -eu
source_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
target="${HOME}/.local/share/jobpilot"
for old in "$target" "${HOME}/.local/share/jobpilot-dev"; do
  if [ -e "$old" ]; then echo "Installation existante dans $old : utilise npm run update, ou installe ailleurs."; exit 1; fi
done
if [ ! -f "$source_dir/RELEASE.json" ] && [ ! -f "$source_dir/PACKAGE-MANIFEST.json" ]; then echo "Utilise un paquet extrait et vérifié."; exit 1; fi
command -v node >/dev/null || { echo "Node.js 24 ou plus récent est requis."; exit 1; }
umask 077
mkdir -p "$(dirname "$target")"; mkdir "$target"
cp -R "$source_dir"/. "$target"/
printf 'Installé dans %s\nPour lancer : cd "%s" && npm start\n' "$target" "$target"
