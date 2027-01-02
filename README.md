# Navgames

Un navigateur Windows réservé aux jeux web, basé sur [Electron](https://www.electronjs.org/) : résolution adaptée quand un jeu rame, compteur d'images par seconde, touches laissées au jeu, pubs bloquées. En 16 langues.

**[Site et téléchargement](https://naiker03.github.io/navgames/)**

## Lancer et compiler

Il faut [Node.js](https://nodejs.org/) 22 ou plus récent.

```
npm install
npm start                # lance l'application
npm test                 # la vérifie de bout en bout (ouvre une fenêtre, charge la carte graphique)
npm run test-usage       # fermeture, F5, résolution par jeu, fenêtres bloquées, manette, effacement (ne charge pas la carte graphique)
npm run installateur     # crée dist/Installer-Navgames.exe et met à jour le site
```

`node outils/test.mjs --sans-charge` saute l'essai qui charge la carte graphique. `node outils/mesure.mjs chrome` ou `nav` compare les images par seconde sur un jeu réel.

## Performances

- **Résolution automatique** : sous 60 images par seconde, baisse si cela en fait gagner, remonte quand la scène s'allège. Un réglage fixe est retenu pour chaque jeu.
- **Rythme stable** (réglage, coupé au départ) : un jeu qui ne suit pas l'écran est appelé un rafraîchissement sur 2, sur 3…
- **Pendant une partie**, le mur de l'accueil rend sa mémoire à la carte graphique.
- **Code des jeux** gardé compilé dès la première visite.

Essayés sans gain mesurable, donc non retenus : priorité haute, jeu réservé à un groupe de cœurs, autres tailles de mémoire JavaScript.

## Pendant une partie

- **Quitter** : le jeu est prévenu et peut sauvegarder ; s'il ne répond pas, il est coupé au bout de 2 secondes.
- **F5** va d'abord au jeu ; un deuxième appui dans les 2 secondes recharge la page.
- **Fenêtres surgissantes** : les connexions courantes s'ouvrent, les autres sont bloquées, avec un bouton pour les ouvrir.
- **Manette** : à l'accueil, A lance le jeu et Y ouvre « Découvrir » (`src/decouvrir.js`) ; en jeu, Select + Start maintenus ramènent à l'accueil.

## Traductions

Les textes de l'application et du site sont dans `traductions/`, un par ligne, dans le même ordre pour chaque langue. `npm run traduire` les vérifie et crée les fichiers utilisés. Les traductions n'ont pas été relues par des locuteurs natifs : les corrections sont bienvenues.

## Publier une version

1. Changer `version` dans `package.json`, puis `npm run installateur`.
2. Créer la version GitHub `vX.Y.Z` avec trois fichiers de `dist/` : l'installateur, son `.blockmap` et `latest.yml`. Les applications installées se mettent à jour grâce à eux.
3. Pousser `docs/`.

Mettre Electron à jour régulièrement : il apporte les correctifs de sécurité de Chromium.

L'application s'appelait « Navigateur Jeux » jusqu'à la 1.1.2. L'identifiant `io.github.naiker03.navigateurjeux` et le dossier des réglages gardent l'ancien nom : les changer couperait les mises à jour et ferait perdre les sauvegardes.

## Licence

GPL 3 ou ultérieure, voir [LICENSE](LICENSE). La police, Archivo, est sous licence SIL Open Font License.
