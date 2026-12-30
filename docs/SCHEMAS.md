# Schémas d'architecture

Cinq vues de la V1. Le texte de référence est [ARCHITECTURE.md](../ARCHITECTURE.md), les raisons sont dans les [décisions](adr/README.md).

## Qui parle à qui

```mermaid
flowchart TB
    subgraph PC["PC de l'utilisateur"]
        UI["Interface Angular /app/"]
        SRV["Serveur Node.js"]
        DB[("SQLite chiffré")]
        OLL["Ollama, facultatif"]
        VOIX["Voix : Whisper et Piper, processus à part"]
        NAV["Chrome, Edge ou Chromium, profil vide"]
        ISO["Lecture de documents, processus isolé"]
    end
    TEL["Compagnon Android, iOS"]
    subgraph EXT["Services choisis par l'utilisateur"]
        MAIL["Gmail, Outlook, IMAP"]
        JOBS["France Travail, Adzuna, Greenhouse, Lever"]
    end
    UI -- "boucle locale, jeton CSRF" --> SRV
    TEL -- "HTTPS, réseau privé, appareil associé" --> SRV
    SRV --> DB
    SRV -- "127.0.0.1" --> OLL
    SRV -- "octets du document" --> ISO
    SRV -- "son d’une phrase, texte à lire" --> VOIX
    SRV --> NAV
    NAV -- "pages permises, robots.txt respecté" --> JOBS
    ISO -- "texte seulement" --> SRV
    SRV -- "liste fermée d'adresses" --> MAIL
    SRV -- "liste fermée d'adresses" --> JOBS
```

Aucun serveur de l'éditeur n'apparaît ici, parce qu'il n'y en a pas.

## Les modules du serveur

```mermaid
flowchart LR
    HTTP["http : hôte, origine, jeton, limites"] --> MOD
    subgraph MOD["modules : aucun n'importe un autre"]
        direction TB
        M1["jobs, watch"]
        M2["applications, assurance"]
        M3["mail, planning"]
        M4["agents, reporting, overview"]
        M5["profiles, career, workshop"]
        M6["mobile, protection, support, system"]
    end
    COMP["composition : seul à tout connaître"] -. "assemble" .-> MOD
    MOD --> LIB["lib : règles métier réutilisables"]
    MOD --> STO["storage : base, chiffrement, migrations"]
```

`tests/architecture.test.mjs` refuse un import entre deux modules.

## Un envoi, du dossier à la preuve

```mermaid
sequenceDiagram
    actor C as Candidat
    participant J as JobPilot
    participant G as Garde des envois
    participant F as Messagerie
    C->>J: relit et valide la révision
    J->>J: fige le PDF et son empreinte
    C->>J: demande l'envoi
    J->>G: arrêt d'urgence, incident, quota, doublon ?
    G-->>C: accord de 5 minutes, lié au contenu
    C->>J: confirme
    J->>J: consomme l'accord avant d'appeler
    J->>F: un seul message
    alt réponse reçue
        F-->>J: accepté
        J-->>C: « pris par le fournisseur »
    else réponse perdue
        F--xJ: rien
        J-->>C: « incertain », aucun nouvel essai
    end
```

## Une tâche d'agent

```mermaid
stateDiagram-v2
    [*] --> attente
    attente --> execution: mémoire, disque et quota suffisants
    attente --> annulee: candidat ou arrêt d'urgence
    execution --> reussie
    execution --> echec
    execution --> interrompue: JobPilot s'est arrêté
    echec --> attente: reprise demandée, 3 essais au plus
    interrompue --> attente: reprise demandée, 3 essais au plus
    reussie --> [*]
    annulee --> [*]
```

Rien ne reprend seul : une tâche interrompue se voit et se relance à la main. La file est dans SQLite. Redis, s'il est là, ne garde qu'un battement technique : le couper ne perd rien.

## Exploitation, en option

```mermaid
flowchart LR
    PM2["PM2 ou Docker"] --> SRV["JobPilot"]
    SRV -- "/metrics, nombres seulement" --> PROM["Prometheus"]
    PROM --> GRAF["Grafana"]
    PROM -- "seuil franchi" --> AM["Alertmanager"]
    AM -- "jeton" --> SRV
    SRV --> INC["Incident technique, refermé au retour"]
```

## Données

77 tables, chacune créée par un seul module. Liste complète avec colonnes, index et propriétaire : [schema.json](contrats/schema.json). Ce qui est chiffré, où est la clé et combien de temps une donnée est gardée : [PROTECTION_DES_DONNEES.md](PROTECTION_DES_DONNEES.md).
