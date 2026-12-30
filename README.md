# Vavou Coiffure · Réservation en ligne

[Démo sans compte](https://vavou-demo-faty.vercel.app/) · [Étude de cas](https://fatydm.github.io/fatydm.portfolio/projets/vavou/)

Un salon peut recevoir une demande sans avoir encore validé le créneau. J’ai donc prévu deux réponses dans l’interface. Seule une confirmation accompagnée d’une référence permet d’annoncer un rendez-vous confirmé.

**Dans la démo**, choisissez une prestation et un horaire, puis comparez les deux réponses du salon. La simulation ne crée aucun rendez-vous et n’envoie aucun message.

## Du formulaire au salon

J’ai relié le formulaire JavaScript à une fonction Node.js qui vérifie le prix et la durée de la prestation avant l’envoi à Make. Pour les avis, l’affichage dépend de l’accord du client et de l’approbation du salon.

[Lire les tests de réservation](./server.test.js) · [Lire les tests des avis](./reviews.test.js)

## Déploiement Vercel

Le fichier `api/reservations.js` expose `POST /api/reservations` comme fonction Node Vercel, sur le même domaine que le formulaire. Le serveur local n’est pas requis en production. La fonction utilise les variables d’environnement `MAKE_BOOKING_WEBHOOK_URL` et `MAKE_BOOKING_API_KEY` déjà configurées dans Vercel.

Après avoir poussé les changements, Vercel redéploie le site et détecte la fonction sous `api/`. Aucune modification de configuration n’est nécessaire si le projet déploie bien les fichiers du dépôt et si ces deux variables sont définies pour l’environnement (Production, ou Preview pour une prévisualisation).

## Avis clients Airtable

Créez une table `Avis` dans la base Airtable du salon avec ces champs :

| Champ | Type Airtable | Valeurs / usage |
|---|---|---|
| `Nom affiché` | Texte sur une ligne | Nom ou prénom que le client accepte de rendre public |
| `Note` | Évaluation ou nombre entier | Note de 1 à 5 |
| `Commentaire` | Texte long | Avis du client |
| `Date` | Date | Date de l’avis |
| `Statut` | Sélection unique | `En attente`, `Approuvé` ou `Refusé` |
| `Autorisation de publication` | Case à cocher | À cocher uniquement avec l’accord du client pour publier son nom et son avis |

L’endpoint `GET /api/reviews` ne renvoie que les lignes dont le statut est `Approuvé` et l’autorisation cochée. La note moyenne est calculée uniquement sur ces avis. En l’absence d’avis approuvés, le site affiche un message d’attente, sans avis ni note fictifs. L’ajout et la modération des avis se font directement dans Airtable.

Dans Vercel, configurez pour Production (et Preview si nécessaire) les variables `AIRTABLE_PERSONAL_ACCESS_TOKEN`, `AIRTABLE_BASE_ID` et `AIRTABLE_REVIEWS_TABLE_ID`. Le jeton Airtable doit être un Personal Access Token limité à cette base et au droit de lecture des enregistrements (`data.records:read`). L’identifiant de table commence généralement par `tbl`; ne mettez jamais le jeton dans le code ou dans le navigateur.

## Développement local

Pour servir le site et sa route API localement avec Node.js 18 ou plus récent :
```sh
MAKE_BOOKING_WEBHOOK_URL="https://hook.eu1.make.com/URL_DU_WEBHOOK" \
MAKE_BOOKING_API_KEY="VOTRE_CLE_MAKE" \
AIRTABLE_PERSONAL_ACCESS_TOKEN="VOTRE_JETON_AIRTABLE" \
AIRTABLE_BASE_ID="appXXXXXXXXXXXXXX" \
AIRTABLE_REVIEWS_TABLE_ID="tblXXXXXXXXXXXXXX" \
node server.js
```

Ouvrir ensuite `http://localhost:3000`. Ces variables sont lues uniquement par le serveur et ne sont jamais envoyées au navigateur. Ne publiez pas ces valeurs dans le dépôt.

La route `POST /api/reservations` valide les huit champs et les tarifs/durées du catalogue avant d’appeler Make. Pour qu’une demande soit annoncée comme confirmée, configurez le scénario Make pour répondre avec un JSON contenant une référence enregistrée, par exemple `{"reference":"VAV-123"}`. Une réponse HTTP réussie sans `reference` (ou `reservationReference`) est affichée comme « Demande transmise », pas comme une réservation confirmée.

## Tests sans réservation réelle

Les tests remplacent l’appel réseau à Make par une fonction simulée, y compris pour le handler Vercel, et ne contactent aucun webhook :

```sh
node --test server.test.js
```

Les tests du chargement des avis Airtable utilisent des réponses simulées et ne contactent pas Airtable :

```sh
node --test reviews.test.js
```

Pour tester depuis le site déployé sans créer de rendez-vous en production, utilisez une Preview Vercel reliée à un scénario/webhook de test Make. Remplissez le formulaire et cliquez sur « Confirmer ma réservation » : vérifiez la requête dans Make et la réponse affichée. Make doit renvoyer `{"reference":"..."}` uniquement après l’enregistrement effectif du rendez-vous. La production peut ensuite être vérifiée avec une réservation réelle contrôlée.
