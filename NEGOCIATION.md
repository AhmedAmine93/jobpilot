# Comparer les propositions d'emploi et préparer une négociation

Le module Propositions est disponible sur le PC dès JobPilot 2.3. Il utilise un agent déterministe **sans appel OpenAI, Ollama ou service externe**. Les données restent dans SQLite et la sauvegarde privée. Le module n'est pas un service de conseil financier ou juridique.

## Utilisation

1. Choisir le profil professionnel actif. Ouvrir **Propositions** puis renseigner les critères et leur importance de 1 à 5. Les minima et maxima sont distincts des cibles de négociation ; les seuils de recherche existants ne sont pas repris automatiquement.
2. Enregistrer une proposition, ou partir d'une annonce suivie via **Enregistrer une proposition**. Seuls le nom du poste, l'entreprise et le lieu sont repris. Les autres données doivent correspondre à des conditions réellement communiquées par le recruteur.
3. Laisser les informations inconnues vides ; saisir zéro si la condition est réellement nulle (par exemple, aucune prime garantie). Renseigner une date d'échéance seulement si elle est connue. Mettre à jour la proposition en cas de changement ; les révisions antérieures restent consultables.
4. Sélectionner jusqu'à quatre propositions pour afficher leurs conditions et la comparaison aux critères. Aucun classement automatique entre freelance et salariat.
5. Ouvrir une proposition puis **Préparer un brouillon local**. Confirmer et relire le brouillon. Une cible de négociation explicitement saisie peut être proposée, mais les minima privés ne sont pas communiqués. Le brouillon est versionné et marqué obsolète si les conditions, critères ou profil changent.
6. Si nécessaire, copier manuellement les questions dans son outil de messagerie. Aucun accès aux fonctions d'envoi, d'acceptation, de signature ou de modification du suivi de candidature.

## Lecture des calculs

- Salaire fixe annuel brut : direct si annuel ; salaire mensuel multiplié par le nombre de mois payés par an, taux horaire multiplié par les heures rémunérées par an, uniquement si ces hypothèses sont saisies.
- Total annuel garanti brut : fixe annuel plus prime garantie, uniquement quand les deux valeurs sont connues. Le variable cible est toujours à part. Aucune conversion automatique en net.
- Freelance : TJM HT et, si le nombre de jours facturables estimé est connu, chiffre d'affaires annuel HT estimé. Ni salaire, ni bénéfice, ni volume garanti.
- **Compatibilité** : pour chaque critère applicable, état respecté / non respecté / inconnu. Somme des poids des critères satisfaits divisée par la somme des poids applicables. Les inconnues définissent les bornes minimale et maximale ; la couverture indique la proportion pondérée des critères réellement renseignés. Aucune probabilité d'embauche ni score ATS.
- Les préférences salariales ne sont pas appliquées à une mission freelance et inversement. Le candidat garde la décision ; pas de benchmark de marché, de conseil juridique ou de net estimé.

## Rappels et confidentialité

Les événements liés aux enregistrements, modifications, critères, brouillons et échéances alimentent le journal local. Rappels dédupliqués jusqu'à deux jours avant la date limite et le jour même (fuseau Europe/Paris), lorsque JobPilot tourne. Une échéance passée est signalée. Aucune action automatique n'est exécutée. Le compagnon web peut consulter le profil associé avec la permission `negotiation` ; aucune modification par cette API.

Les sauvegardes contenant des offres, notes et brouillons sont privées. Le dépôt ne contient que des fixtures fictives et du code. Les données ne sont pas intégralement chiffrées au repos : conserver l'installation sous un compte OS de confiance et ne pas exposer les ports.

## Limites

Saisie déclarative, aucun import automatique de propositions depuis des mails/PDF ni vérification du contrat. Pas de simulateur fiscal, de données de marché, de négociation en direct ni de signature. Calculs et flux testés localement, API mobile sur HTTPS et interfaces en DOM simulé ; aucun essai sur appareil physique à ce stade. Le compagnon reste une PWA (pas de build natif Apple/Android).
