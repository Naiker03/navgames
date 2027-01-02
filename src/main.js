const { app, BrowserWindow, WebContentsView, Menu, dialog, ipcMain, screen, session, systemPreferences } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const LANGUES = require('./langues.js');
const MES_JEUX = require('./mes-jeux.js');

const ICONE = path.join(__dirname, 'icone.ico');
const ID = 'io.github.naiker03.navigateurjeux'; // le même que dans package.json ; ancien nom gardé, sinon les applications installées ne se mettraient plus à jour
const BARRE = 48;
const ECHELLES = ['auto', 1, 0.85, 0.75, 0.67, 0.5];
const MOTEURS = ['auto', 'd3d11', 'd3d11on12', 'vulkan', 'gl'];
// Fenêtres surgissantes ouvertes d'office : les connexions à un compte. Les autres sont bloquées, avec un bouton pour les ouvrir.
const CONNEXION = ['accounts.google.com', 'discord.com', 'github.com', 'login.microsoftonline.com', 'login.live.com', 'appleid.apple.com', 'www.facebook.com'];
const SERVICES = /\.(firebaseapp\.com|auth0\.com|supabase\.co|clerk\.accounts\.dev)$/; // connexions toutes faites, courantes dans les jeux web
const PERMIS = ['pointerLock', 'fullscreen', 'keyboardLock', 'clipboard-sanitized-write', 'screen-wake-lock'];
const PUBS = ['doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'google-analytics.com', 'googletagmanager.com', 'adnxs.com', 'amazon-adsystem.com', 'criteo.com', 'criteo.net', 'taboola.com', 'outbrain.com', 'hotjar.com', 'scorecardresearch.com', 'pubmatic.com', 'rubiconproject.com', 'openx.net'];

// ---------- Réglages ----------
// L'application s'appelait « Navigateur Jeux » : le dossier garde ce nom pour ne perdre ni les jeux ni les sauvegardes.
if (!app.commandLine.hasSwitch('user-data-dir')) app.setPath('userData', path.join(app.getPath('appData'), 'Navigateur Jeux'));
const fichier = path.join(app.getPath('userData'), 'reglages.json');
const reglages = {
  jeux: [{ url: 'https://istanbul.fatihd.mov/', nom: 'İstanbul Yolları' }],
  proposes: [], // jeux de NaikeR déjà ajoutés une fois : un jeu retiré ne revient pas
  hud: true, illimite: false, stable: false, moteur: 'auto', pubs: true, langue: 'auto', animations: null, echelles: {}, // animations null : comme Windows
};
try { Object.assign(reglages, JSON.parse(fs.readFileSync(fichier, 'utf8'))); } catch { /* premier lancement */ }
// Ajouté d'office par la 1.1.2, mais cette page n'est plus un jeu.
const RETIRE = 'https://naiker03.github.io/debout-la-ruche/';
if (reglages.proposes.includes(RETIRE)) {
  reglages.proposes = reglages.proposes.filter((u) => u !== RETIRE);
  reglages.jeux = reglages.jeux.filter((j) => j.url !== RETIRE);
}
for (const j of MES_JEUX) {
  if (reglages.proposes.includes(j.url)) continue;
  reglages.proposes.push(j.url);
  const deja = reglages.jeux.find((x) => x.url === j.url);
  if (deja) deja.icone = j.icone; else reglages.jeux.push({ url: j.url, nom: j.nom, icone: j.icone });
}
function enregistrer() {
  fs.mkdirSync(path.dirname(fichier), { recursive: true });
  fs.writeFileSync(fichier + '.tmp', JSON.stringify(reglages, null, 2));
  fs.renameSync(fichier + '.tmp', fichier);
}

// ---------- Options Chromium (lues au démarrage seulement) ----------
const options = app.commandLine;
options.appendSwitch('ignore-gpu-blocklist');
options.appendSwitch('force_high_performance_gpu');
options.appendSwitch('disk-cache-size', String(4 * 1024 ** 3));
options.appendSwitch('gpu-disk-cache-size-kb', String(512 * 1024));
if (!options.hasSwitch('js-flags')) options.appendSwitch('js-flags', '--max-semi-space-size=64'); // moins de pauses du ramasse-miettes
options.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (!options.hasSwitch('use-angle') && reglages.moteur !== 'auto') options.appendSwitch('use-angle', reglages.moteur);
if (reglages.illimite) {
  options.appendSwitch('disable-frame-rate-limit');
  options.appendSwitch('disable-gpu-vsync');
}
const auDemarrage = { moteur: reglages.moteur, illimite: reglages.illimite };

let win, jeu = null, plein = false, maj = null;
let bloquee = null, autorisees = new Set(); // dernière fenêtre bloquée { url, hote }, et sites autorisés pendant cette partie
let manette = false; // une manette a servi à l'accueil
const fermetures = new Set(); // jeux en train de se fermer
let suivi = null; // recherche de mise à jour : 'cherche', 'ajour', 'erreur', ou { version } pendant le téléchargement

// Langue choisie, sinon celle du PC, sinon l'anglais.
function langue() {
  const l = reglages.langue !== 'auto' ? reglages.langue : app.getLocale().split('-')[0];
  return l === 'fr' || Object.hasOwn(LANGUES, l) ? l : 'en';
}
const phrase = (texte) => LANGUES[langue()]?.[texte] || texte;
const tr = (texte, ...v) => phrase(texte).replace(/\{(\d)\}/g, (_m, i) => v[i]);

const estWeb = (u) => { try { return /^https?:$/.test(new URL(u).protocol); } catch { return false; } };
// Page HTML de ce PC. Les adresses réseau (file://serveur/...) sont refusées : Windows y enverrait les identifiants de session.
const estLocal = (u) => { try { const x = new URL(u); return x.protocol === 'file:' && !x.host && /^\/[a-z]:\/(?!\/).*\.html?$/i.test(x.pathname); } catch { return false; } };
const hote = (u) => { try { return new URL(u).host; } catch { return ''; } };
// L'échelle est retenue par jeu, donc par page : plusieurs jeux peuvent partager le même site.
const cleEchelle = (u) => (estLocal(u) ? 'file:' + new URL(u).pathname : estWeb(u) ? hote(u) + new URL(u).pathname.replace(/\/(index\.html?)?$/, '') : '');
const estConnexion = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && (CONNEXION.includes(x.host) || SERVICES.test(x.host) || x.pathname.startsWith('/__/auth/')); } catch { return false; } };
const estPub = (u) => reglages.pubs && PUBS.some((d) => ('.' + hote(u)).endsWith('.' + d));
const echelleDe = (u) => reglages.echelles[cleEchelle(u)] ?? 'auto';

function versUrl(texte) {
  const t = String(texte).trim().replace(/^"(.*)"$/, '$1'); // « Copier en tant que chemin d'accès » ajoute des guillemets
  if (!t) return null;
  if (/^file:/i.test(t)) return t;
  if (/^[a-z]:[\\/]/i.test(t)) return pathToFileURL(t).href;
  if (/^https?:\/\//i.test(t)) return estWeb(t) ? t : null;
  if (/^localhost(:\d+)?(\/|$)/i.test(t)) return 'http://' + t;
  if (!/\s/.test(t) && /^[^/]+\.[^/.]+/.test(t) && estWeb('https://' + t)) return 'https://' + t;
  return 'https://duckduckgo.com/?q=' + encodeURIComponent(t);
}

function etat() {
  const wc = jeu?.webContents;
  const url = wc?.getURL() || '';
  return {
    enJeu: !!jeu, url, titre: wc?.getTitle() || '', charge: !!wc?.isLoading(),
    retour: !!wc?.navigationHistory.canGoBack(), echelle: echelleDe(url),
    favori: reglages.jeux.some((j) => j.url === url),
    jeux: reglages.jeux, hud: reglages.hud, illimite: reglages.illimite, stable: reglages.stable, moteur: reglages.moteur, pubs: reglages.pubs,
    animations: reglages.animations ?? !systemPreferences.getAnimationSettings().prefersReducedMotion,
    bloquee: bloquee?.hote, maj, suivi, version: app.getVersion(), majPossible: app.isPackaged, langue: langue(), choixLangue: reglages.langue, redemarrer: reglages.moteur !== auDemarrage.moteur || reglages.illimite !== auDemarrage.illimite,
  };
}
const diffuser = () => { if (win && !win.isDestroyed()) win.webContents.send('etat', etat()); };

function hertz() {
  return Math.round(screen.getDisplayMatching(win.getBounds()).displayFrequency) || 60;
}
function configJeu(url) {
  return { echelle: echelleDe(url), hud: reglages.hud, stable: reglages.stable && !auDemarrage.illimite, hertz: hertz(), manette, mots: [phrase('{0} i/s   1 % bas {1}'), phrase('échelle {0} %')] };
}
function envoyerAuJeu() {
  if (!jeu) return;
  const c = configJeu(jeu.webContents.getURL());
  for (const f of jeu.webContents.mainFrame.framesInSubtree) f.send('config', c);
}

// Court message par-dessus le jeu.
function annoncer(texte) {
  if (jeu) for (const f of jeu.webContents.mainFrame.framesInSubtree) f.send('message', texte);
}

function placer() {
  if (!jeu) return;
  const [l, h] = win.getContentSize();
  const y = plein ? 0 : BARRE;
  jeu.setBounds({ x: 0, y, width: l, height: Math.max(0, h - y) });
}
function pleinEcran(oui) {
  plein = oui;
  if (win.isFullScreen() !== oui) win.setFullScreen(oui);
  placer();
}

// Le processus du jeu et celui de la carte graphique passent avant les tâches de fond.
function prioriser() {
  const pids = app.getAppMetrics().filter((m) => m.type === 'GPU').map((m) => m.pid);
  const p = jeu?.webContents.getOSProcessId();
  if (p) pids.push(p);
  for (const pid of pids) { try { os.setPriority(pid, os.constants.priority.PRIORITY_ABOVE_NORMAL); } catch { /* processus terminé */ } }
}

// ---------- Affiches de l'accueil ----------
// Celles de MES_JEUX sont fournies. Pour les autres favoris, c'est la dernière image vue en quittant le jeu, gardée sur ce PC.
const dossierAffiches = path.join(app.getPath('userData'), 'affiches');
const fichierAffiche = (url) => path.join(dossierAffiches, crypto.createHash('sha256').update(url).digest('hex').slice(0, 24) + '.jpg');
const fournie = (url) => MES_JEUX.some((j) => j.url === url) && path.join(__dirname, 'affiches', new URL(url).pathname.split('/')[1] + '.webp');
function affiche(url) {
  const f = fournie(url);
  try { return `data:image/${f ? 'webp' : 'jpeg'};base64,` + fs.readFileSync(f || fichierAffiche(url), 'base64'); } catch { return null; }
}
async function photographier() {
  const wc = jeu?.webContents, url = wc?.getURL();
  if (!url || fournie(url) || !reglages.jeux.some((j) => j.url === url)) return;
  const image = await Promise.race([wc.capturePage().catch(() => null), new Promise((r) => { setTimeout(r, 400, null); })]);
  if (!image || image.isEmpty()) return;
  const { width: l, height: h } = image.getSize();
  const c = Math.min(l, Math.round(h * 16 / 9)), b = Math.min(h, Math.round(l * 9 / 16)); // milieu de l'image, en 16:9
  try {
    fs.mkdirSync(dossierAffiches, { recursive: true });
    fs.writeFileSync(fichierAffiche(url), image.crop({ x: (l - c) >> 1, y: (h - b) >> 1, width: c, height: b }).resize({ width: 1280 }).toJPEG(80));
    win.webContents.send('affiche', url, affiche(url));
  } catch { /* disque plein : l'accueil garde l'icône */ }
}
const oublier = (url) => fs.rmSync(fichierAffiche(url), { force: true });

function fermerJeu() {
  if (!jeu) return;
  const v = jeu, wc = v.webContents;
  jeu = null; bloquee = null;
  win.contentView.removeChildView(v);
  wc.setAudioMuted(true);
  // Le jeu est prévenu (beforeunload, pagehide) : beaucoup sauvegardent à ce moment. S'il ne répond pas, il est coupé.
  const fin = new Promise((r) => { wc.once('destroyed', r); setTimeout(r, 4000); }).then(() => fermetures.delete(fin));
  fermetures.add(fin);
  setTimeout(() => { if (!wc.isDestroyed()) wc.close(); }, 2000);
  wc.close({ waitForBeforeUnload: true });
  if (plein) pleinEcran(false);
  win.webContents.focus();
  diffuser();
}

async function accueil() { const v = jeu; await photographier(); if (v && jeu === v) fermerJeu(); }

// Petites fenêtres (connexion, lien autorisé) : pas de barre d'adresse, donc le titre montre toujours le vrai site.
const fenetre = () => ({ width: 520, height: 700, autoHideMenuBar: true, parent: win });
function surveiller(w) {
  const titrer = () => w.setTitle(hote(w.webContents.getURL()) || 'Navgames');
  w.on('page-title-updated', (e) => { e.preventDefault(); titrer(); });
  w.webContents.on('did-navigate', titrer);
  w.webContents.on('will-navigate', (e) => { if (!estWeb(e.url)) e.preventDefault(); });
  w.webContents.setWindowOpenHandler(({ url }) => (estConnexion(url) ? { action: 'allow', overrideBrowserWindowOptions: fenetre() } : { action: 'deny' }));
  w.webContents.on('did-create-window', surveiller);
}

function ouvrir(url) {
  if (!estWeb(url) && !estLocal(url)) return win.webContents.send('erreur', tr('Impossible d\'ouvrir {0} ({1}).', url, '.html'));
  if (!jeu) {
    autorisees = new Set();
    jeu = new WebContentsView({ webPreferences: {
      preload: path.join(__dirname, 'preload-jeu.js'), partition: 'persist:jeux',
      sandbox: true, contextIsolation: true, nodeIntegration: false, nodeIntegrationInSubFrames: true, spellcheck: false,
      v8CacheOptions: 'bypassHeatCheck', // code du jeu gardé compilé dès la première visite
    } });
    jeu.setBackgroundColor('#000000');
    win.contentView.addChildView(jeu);
    placer();
    const wc = jeu.webContents;
    for (const e of ['did-start-loading', 'did-stop-loading', 'did-navigate', 'did-navigate-in-page', 'page-title-updated']) wc.on(e, diffuser);
    wc.on('did-navigate', () => { bloquee = null; prioriser(); diffuser(); });
    wc.on('will-prevent-unload', (e) => e.preventDefault()); // « Voulez-vous quitter ? » : sans cela, recharger et changer d'adresse restent sans effet
    wc.on('did-create-window', surveiller);
    wc.on('page-favicon-updated', (_e, icones) => {
      const j = reglages.jeux.find((x) => x.url === wc.getURL());
      const i = icones.find((u) => u.length < 20000 && /^(https:|data:image\/)/.test(u));
      if (j?.icone && i?.endsWith('/favicon.ico')) return; // adresse par défaut, souvent vide
      if (j && i && j.icone !== i) { j.icone = i; enregistrer(); diffuser(); }
    });
    wc.on('will-navigate', (e) => { if (!estWeb(e.url) && !(estLocal(e.url) && estLocal(wc.getURL()))) e.preventDefault(); }); // un site ne peut pas ouvrir un fichier du PC
    wc.on('did-fail-load', (_e, code, _d, u, principal) => {
      if (principal && code !== -3 && jeu?.webContents === wc) win.webContents.send('erreur', tr('Impossible d\'ouvrir {0} ({1}).', hote(u) || u, _d || code)), fermerJeu();
    });
    wc.on('render-process-gone', (_e, d) => {
      if (d.reason === 'clean-exit' || jeu?.webContents !== wc) return;
      win.webContents.send('erreur', tr(d.reason === 'oom' ? 'Le jeu a manqué de mémoire et s\'est arrêté.' : 'Le jeu s\'est arrêté brutalement.'));
      fermerJeu();
    });
    wc.on('enter-html-full-screen', () => pleinEcran(true));
    wc.on('leave-html-full-screen', () => pleinEcran(false));
    wc.on('before-input-event', raccourcis);
    wc.setWindowOpenHandler(({ url: u }) => {
      const vide = u === 'about:blank', h = hote(u) || u;
      if (estConnexion(u) || ((estWeb(u) || vide) && autorisees.has(h))) return { action: 'allow', overrideBrowserWindowOptions: fenetre() };
      if ((estWeb(u) || vide) && !estPub(u)) {
        bloquee = { url: u, hote: h };
        diffuser();
        if (plein) annoncer(tr('Fenêtre bloquée : {0}', h)); // la barre et son bouton sont cachés
      }
      return { action: 'deny' };
    });
  }
  jeu.webContents.loadURL(url).catch(() => { /* traité par did-fail-load */ });
  jeu.webContents.focus();
  diffuser();
}

// Pas de Ctrl+W, Ctrl+R ni Ctrl+S : ces touches restent au jeu (s'accroupir et avancer ne ferme rien).
// F5 va d'abord au jeu (souvent la sauvegarde rapide) ; un deuxième appui dans les 2 s recharge.
let f5 = 0;
function raccourcis(e, i) {
  if (i.type !== 'keyDown' || i.isAutoRepeat) return;
  if (i.key === 'F11') pleinEcran(!plein);
  else if (i.key === 'F5') {
    if (!jeu) return;
    if (Date.now() - f5 > 2000) { f5 = Date.now(); annoncer(phrase('Appuyez encore sur F5 pour recharger le jeu.')); return; }
    f5 = 0;
    jeu.webContents.reload();
  }
  else if (i.key === 'F12' && jeu) jeu.webContents.openDevTools({ mode: 'detach' });
  else if (i.control && i.shift && i.key.toLowerCase() === 'f') { reglages.hud = !reglages.hud; enregistrer(); envoyerAuJeu(); diffuser(); }
  else return;
  e.preventDefault();
}

function filtrerPubs() {
  const s = session.fromPartition('persist:jeux');
  if (!reglages.pubs) return s.webRequest.onBeforeRequest(null);
  s.webRequest.onBeforeRequest({ urls: PUBS.map((d) => `*://*.${d}/*`) }, (d, cb) => cb({ cancel: d.resourceType !== 'mainFrame' }));
}

// ---------- Mises à jour ----------
// Un navigateur doit suivre les correctifs de sécurité de Chromium : la nouvelle version est téléchargée
// depuis GitHub, vérifiée par son empreinte, puis installée à la fermeture.
let majeur = null, demandee = false;
function chercherMaj(clic = false) {
  if (!app.isPackaged || maj || suivi === 'cherche' || suivi?.version) return;
  demandee = clic || suivi === 'erreur'; // l'échec d'une recherche demandée reste affiché
  const noter = (v) => { suivi = v; diffuser(); };
  if (!majeur) {
    majeur = require('electron-updater').autoUpdater;
    majeur.on('error', () => noter(demandee ? 'erreur' : null)); // recherche automatique hors ligne : sans message, nouvel essai plus tard
    majeur.on('update-not-available', () => noter('ajour'));
    majeur.on('update-available', (i) => noter({ version: i.version }));
    majeur.on('update-downloaded', (i) => { maj = i.version; noter(null); });
  }
  noter('cherche');
  majeur.checkForUpdates().catch(() => { /* idem */ });
}

// ---------- Messages ----------
const interne = (f) => (e, ...a) => { if (win && e.sender === win.webContents) return f(...a); };
ipcMain.handle('etat', interne(etat));
ipcMain.on('aller', interne((t) => { const u = versUrl(t); if (u) ouvrir(u); }));
ipcMain.on('accueil', interne(accueil));
ipcMain.on('accueil-manette', (e) => { if (jeu && e.sender === jeu.webContents) accueil(); });
ipcMain.on('manette', interne(() => { manette = true; envoyerAuJeu(); }));
ipcMain.on('debloquer', interne(() => {
  if (!jeu || !bloquee) return;
  const { url, hote: h } = bloquee;
  autorisees.add(h); bloquee = null; diffuser();
  if (!estWeb(url)) { annoncer(phrase('Fenêtre autorisée. Recommencez dans le jeu.')); return; }
  const w = new BrowserWindow({ ...fenetre(), webPreferences: { partition: 'persist:jeux', sandbox: true, contextIsolation: true, spellcheck: false } });
  surveiller(w);
  w.loadURL(url).catch(() => { /* la fenêtre reste vide, à fermer */ });
}));
// Données des jeux : le cache seul, ou tout (sauvegardes et connexions comprises). La liste des jeux est dans reglages.json, à part.
ipcMain.handle('cache', interne(async () => Math.round(await session.fromPartition('persist:jeux').getCacheSize() / 1e6)));
ipcMain.handle('effacer', interne(async (tout) => {
  if (jeu) return;
  await Promise.all(fermetures); // un jeu qui se ferme peut encore écrire
  const s = session.fromPartition('persist:jeux');
  await s.clearCache();
  await s.clearCodeCaches({});
  if (tout === true) await s.clearData();
}));
ipcMain.handle('affiches', interne(() => Object.fromEntries(reglages.jeux.map((j) => [j.url, { image: affiche(j.url), teinte: MES_JEUX.find((m) => m.url === j.url)?.teinte }]))));
// Une image d'un autre site ne peut pas être dessinée sur le mur 3D : l'application la relit elle-même (icônes des favoris seulement).
ipcMain.handle('icone', interne(async (url) => {
  if (!/^https:/.test(url) || !reglages.jeux.some((j) => j.icone === url)) return null;
  try {
    const r = await session.defaultSession.fetch(url, { signal: AbortSignal.timeout(8000), credentials: 'omit' }), type = (r.headers.get('content-type') || '').split(';')[0].trim();
    if (!r.ok || !/^image\/[\w.+-]+$/.test(type) || +r.headers.get('content-length') > 1e6) return null;
    const b = Buffer.from(await r.arrayBuffer());
    return b.length < 1e6 ? `data:${type};base64,${b.toString('base64')}` : null;
  } catch { return null; }
}));
ipcMain.on('retour', interne(() => jeu?.webContents.navigationHistory.goBack()));
ipcMain.on('recharger', interne(() => jeu?.webContents.reload()));
ipcMain.on('plein', interne(() => { pleinEcran(true); jeu?.webContents.focus(); }));
ipcMain.on('relancer', interne(() => { app.relaunch(); app.quit(); }));
ipcMain.on('chercher', interne(() => chercherMaj(true)));
ipcMain.on('installer', interne(() => { if (maj) majeur.quitAndInstall(true, true); }));
ipcMain.on('favori', interne(() => {
  if (!jeu) return;
  const url = jeu.webContents.getURL();
  const i = reglages.jeux.findIndex((j) => j.url === url);
  if (i >= 0) { reglages.jeux.splice(i, 1); oublier(url); }
  else reglages.jeux.push({ url, nom: jeu.webContents.getTitle() || hote(url) || url });
  enregistrer(); diffuser();
  if (i < 0) photographier();
}));
ipcMain.on('retirer', interne((url) => { oublier(url); reglages.jeux = reglages.jeux.filter((j) => j.url !== url); enregistrer(); diffuser(); }));
ipcMain.on('echelle', interne((v) => {
  const val = v === 'auto' ? v : Number(v);
  const h = jeu && cleEchelle(jeu.webContents.getURL());
  if (!h || !ECHELLES.includes(val)) return;
  reglages.echelles[h] = val;
  enregistrer(); envoyerAuJeu(); diffuser(); jeu.webContents.focus();
}));
ipcMain.on('regler', interne((cle, v) => {
  if (cle === 'langue' ? !(v === 'auto' || v === 'fr' || (typeof v === 'string' && Object.hasOwn(LANGUES, v))) : cle === 'moteur' ? !MOTEURS.includes(v) : !(['hud', 'illimite', 'stable', 'pubs', 'animations'].includes(cle) && typeof v === 'boolean')) return;
  reglages[cle] = v;
  enregistrer();
  if (cle === 'pubs') filtrerPubs();
  envoyerAuJeu(); diffuser();
}));
ipcMain.on('config-jeu', (e) => {
  e.returnValue = jeu && e.sender === jeu.webContents ? configJeu(jeu.webContents.getURL() || e.senderFrame?.url) : null;
});

// ---------- Démarrage ----------
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    app.setAppUserModelId(ID);
    Menu.setApplicationMenu(null);
    const s = session.fromPartition('persist:jeux');
    s.setUserAgent(s.getUserAgent().replace(/ (navgames|navigateur-?jeux|Electron)\/\S+/gi, ''));
    s.setPermissionCheckHandler((_w, p) => PERMIS.includes(p));
    s.setPermissionRequestHandler((_w, p, cb, d) => {
      if (PERMIS.includes(p)) return cb(true);
      if (p !== 'media') return cb(false);
      dialog.showMessageBox(win, { type: 'question', message: tr('{0} veut utiliser votre micro ou votre caméra.', hote(d.requestingUrl) || d.requestingUrl), buttons: [tr('Refuser'), tr('Autoriser')], defaultId: 0, cancelId: 0 })
        .then((r) => cb(r.response === 1));
    });
    filtrerPubs();

    win = new BrowserWindow({
      width: 1600, height: 900, minWidth: 760, minHeight: 480, backgroundColor: '#07080d', show: false, title: 'Navgames', icon: ICONE,
      webPreferences: { preload: path.join(__dirname, 'preload-ui.js'), sandbox: true, contextIsolation: true },
    });
    // Pour qu'épingler à la barre des tâches relance bien le navigateur, avec son icône.
    win.setAppDetails({ appId: ID, appIconPath: app.isPackaged ? process.execPath : ICONE, appIconIndex: 0, relaunchCommand: app.isPackaged ? `"${process.execPath}"` : `"${process.execPath}" "${path.join(__dirname, '..')}"`, relaunchDisplayName: 'Navgames' });
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('before-input-event', raccourcis);
    win.on('resize', placer);
    win.on('leave-full-screen', () => pleinEcran(false));
    win.on('moved', envoyerAuJeu);
    win.on('close', (e) => { // laisse au jeu le temps de sauvegarder
      if (!jeu && !fermetures.size) return;
      e.preventDefault();
      fermerJeu();
      win.hide();
      Promise.all(fermetures).then(() => win.close());
    });
    win.on('focus', () => { if (jeu) jeu.webContents.focus(); });
    win.once('ready-to-show', () => {
      if (!options.hasSwitch('fenetre')) win.maximize();
      win.show();
      const u = options.getSwitchValue('ouvrir');
      if (u) { ouvrir(versUrl(u)); if (options.hasSwitch('plein-ecran')) pleinEcran(true); }
    });
    win.loadFile(path.join(__dirname, 'ui.html'));
    setInterval(prioriser, 15000).unref();
    setTimeout(() => chercherMaj(), 4000);
    setInterval(() => chercherMaj(), 6 * 3600 * 1000).unref();
  });
}
