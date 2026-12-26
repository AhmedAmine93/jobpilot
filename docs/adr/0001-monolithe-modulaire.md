# 0001 — Monolithe modulaire

**Contexte.** JobPilot tourne sur l'ordinateur d'une seule personne. Des services séparés imposeraient un réseau interne, plusieurs processus et une installation plus lourde.

**Décision.** Un seul processus Node. Chaque domaine vit dans `server/modules/<domaine>` et n'importe jamais un autre module. `server/composition.mjs` est le seul endroit qui les assemble.

**Conséquences.** L'installation reste simple et un module peut devenir un service plus tard. `tests/architecture.test.mjs` refuse un import entre modules.
