# Lecteur musical YouTube : descriptif

Statut : validé et construit.

## Pourquoi
Écouter gratuitement des morceaux connus, à la demande, sans prendre Spotify Premium et sans posséder de fichiers.

## Ce que fait l'app
- **Recherche** d'un titre ou d'un artiste. Elle part à la validation, pas à chaque lettre, pour économiser les recherches.
- **Coller un lien YouTube** pour ajouter un morceau sans dépenser de recherche.
- **Lecture** dans le lecteur officiel YouTube, toujours visible : pause, précédent, suivant, avance, volume.
- **File d'attente**, lecture aléatoire, répétition (un titre ou toute la liste).
- **Favoris et playlists** : créer, renommer, supprimer, réordonner.
- **Historique** des écoutes récentes.
- **Exporter / importer** ses playlists dans un fichier, pour les sauvegarder ou changer d'appareil.
- **Écran maintenu allumé** pendant la lecture sur téléphone, quand le navigateur le permet.

## À quoi ça ressemble
Style sombre, identité propre (ni nom, ni logo, ni couleurs de Spotify).

    ORDINATEUR
    +-----------+--------------------------+--------------+
    | Accueil   | [ Rechercher...        ] | +----------+ |
    | Recherche |                          | |  vidéo   | |
    | Favoris   |  Titre      Artiste  ♥ + | | YouTube  | |
    | Playlists |  Titre      Artiste  ♥ + | +----------+ |
    |  - Sport  |  Titre      Artiste  ♥ + | À suivre     |
    |  - Chill  |                          | 1. ...       |
    +-----------+--------------------------+--------------+
    |  Titre en cours    |<  ||  >|   1:12 ---o---- 3:40  |
    +-----------------------------------------------------+

Téléphone : vidéo en haut, liste dessous, commandes puis navigation en bas.

## Limites acceptées
- Publicités YouTube conservées. Aucun blocage, aucun téléchargement.
- Pas de lecture écran verrouillé, en arrière-plan ou hors ligne.
- Vidéo jamais masquée ni recouverte.
- Certains clips refusent la lecture hors de YouTube : l'app l'indique et passe au suivant.
- Environ 100 recherches par jour avec la clé gratuite (valeur officielle). Écouter ses playlists n'en consomme pas.

## Approches
1. **App web installable avec lecteur YouTube officiel : retenue.** Titres connus à la demande. Contrepartie : publicités et écran allumé.
2. Radios et musique libre : meilleure en fond, mais pas de choix précis des tubes. Écartée par l'utilisateur.
3. Fichiers personnels : sans pub et hors ligne, mais l'utilisateur n'a aucun fichier.

## Choix techniques (proposés par Claude)
- HTML, CSS et JavaScript simples, sans serveur ni compte utilisateur.
- Playlists et réglages stockés dans le navigateur de l'appareil.
- Clé Google saisie une fois dans les réglages, gardée sur l'appareil, jamais écrite dans le code. Elle doit être limitée à l'adresse de l'app et à l'API YouTube.
- Mise en ligne sur un hébergement gratuit de pages web, sans doute GitHub Pages.
- Titres et miniatures actualisés au moins tous les 30 jours.
- Liens vers les conditions de YouTube et les règles de confidentialité de Google.
- Usage personnel, pas de publication dans un store.

## Cas d'erreur
Messages clairs pour : clé absente ou refusée, limite de recherches atteinte, pas de connexion, morceau indisponible. Les playlists restent consultables dans tous les cas.

## Vérification
- Tests automatiques : file d'attente, aléatoire, répétition, playlists, export/import, erreurs.
- Contrôle visuel aux tailles ordinateur et téléphone avec des données factices.
- À tester avec l'utilisateur : vraie recherche et vraie lecture, avec sa clé.
- Règles officielles relues le 1er janvier 2027 : lecteur visible et jamais recouvert, 200 x 200 px minimum, pas de lecture en arrière-plan, enchaînement seulement quand la vidéo est visible, miniatures cliquables d'au moins 120 x 70 px, données actualisées sous 30 jours, 100 recherches par jour, accord de l'utilisateur au premier lancement.
- Point d'attention : YouTube interdit les apps qui imitent son service sans valeur ajoutée. L'app reste donc un outil personnel.
