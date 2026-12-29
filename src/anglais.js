// Chaque texte français sert de clé. Utilisé par la fenêtre (balise script) et par main.js (require).
const ANGLAIS = {
  'Accueil': 'Home', 'Page précédente': 'Previous page', 'Recharger': 'Reload', 'Recharger (F5)': 'Reload (F5)',
  'Adresse d\'un jeu, ou recherche': 'Game address, or search', 'Adresse': 'Address',
  'Ajouter à mes jeux': 'Add to my games', 'Retirer de mes jeux': 'Remove from my games', 'Retirer {0}': 'Remove {0}',
  'Résolution': 'Resolution', 'Résolution à laquelle le jeu est calculé': 'Resolution the game is rendered at',
  'Plein écran': 'Full screen', 'Plein écran (F11)': 'Full screen (F11)',
  'Mes jeux': 'My games', 'Aucun jeu enregistré. Ouvrez une adresse en haut, puis cliquez sur ☆ pour la garder ici.': 'No saved games. Open an address above, then click ☆ to keep it here.',
  'Réglages': 'Settings', 'Compteur d\'images par seconde': 'Frame rate counter', 'Ctrl + Maj + F pendant le jeu': 'Ctrl + Shift + F while playing',
  'Bloquer pubs et traceurs': 'Block ads and trackers', 'À couper si un portail de jeux refuse de démarrer': 'Turn off if a game portal refuses to start',
  'Images par seconde illimitées': 'Unlimited frame rate', 'Dépasse la fréquence de l\'écran : l\'image peut se déchirer et la carte chauffe plus': 'Goes beyond the screen refresh rate: the picture may tear and the graphics card runs hotter',
  'Moteur graphique': 'Graphics engine', 'À changer seulement si un jeu s\'affiche mal': 'Change only if a game displays incorrectly', 'Automatique': 'Automatic',
  'Ce changement s\'applique au prochain démarrage.': 'This change applies the next time the app starts.', 'Redémarrer maintenant': 'Restart now',
  'La version {0} est prête. Elle s\'installera à la fermeture.': 'Version {0} is ready. It will be installed when you close the app.', 'Installer maintenant': 'Install now',
  'Impossible d\'ouvrir {0} ({1}).': 'Could not open {0} ({1}).', 'Le jeu a manqué de mémoire et s\'est arrêté.': 'The game ran out of memory and stopped.', 'Le jeu s\'est arrêté brutalement.': 'The game stopped unexpectedly.',
  '{0} veut utiliser votre micro ou votre caméra.': '{0} wants to use your microphone or camera.', 'Refuser': 'Deny', 'Autoriser': 'Allow',
};
if (typeof module !== 'undefined') module.exports = ANGLAIS;
