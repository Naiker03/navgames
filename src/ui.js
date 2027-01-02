const $ = (id) => document.getElementById(id);
const el = (t, p = {}, ...e) => { const n = Object.assign(document.createElement(t), p); n.append(...e); return n; };

const NOMS = { fr: 'Français', en: 'English', es: 'Español', pt: 'Português', it: 'Italiano', de: 'Deutsch', nl: 'Nederlands', pl: 'Polski', tr: 'Türkçe', ru: 'Русский', uk: 'Українська', ar: 'العربية', hi: 'हिन्दी', zh: '中文', ja: '日本語', ko: '한국어' };
for (const l in NOMS) document.querySelector('[data-cle=langue]').add(new Option(NOMS[l], l));
let langue = 'fr';
const tr = (texte, ...v) => (LANGUES[langue]?.[texte] || texte).replace(/\{(\d)\}/g, (_m, i) => v[i]);

// Textes français de la page, gardés pour pouvoir changer de langue sans recharger.
const textes = [];
{
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const n = w.currentNode, t = n.data.trim(); if (t && !n.parentNode.closest('script')) textes.push([t, (x) => { n.data = n.data.replace(n.data.trim(), () => x); }]); }
  for (const a of ['title', 'placeholder', 'aria-label']) for (const e of document.querySelectorAll(`[${a}]`)) textes.push([e.getAttribute(a), (x) => e.setAttribute(a, x)]);
}
function traduire(l) {
  langue = l;
  document.documentElement.lang = l;
  document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr';
  catalogue();
  for (const [t, mettre] of textes) { const touche = t.match(/ \(F\d+\)$/)?.[0] || ''; mettre(tr(t.slice(0, t.length - touche.length)) + touche); }
}

// ---------- Découvrir ----------
function catalogue() {
  $('catalogue').replaceChildren(...DECOUVRIR.flatMap(([genre, ...jeux]) => [el('h3', { textContent: tr(genre) }), ...jeux.map(([nom, url]) => {
    const b = el('button', { type: 'button' }, el('span', { textContent: nom, translate: false }), el('small', { textContent: new URL(url).host.replace(/^www\./, ''), translate: false }));
    b.onclick = () => { $('decouvrir').close(); $('erreur').hidden = true; nav.envoyer('aller', url); };
    return b;
  })]));
}
catalogue();

// ---------- Accueil ----------
const H = document.documentElement, B = document.body;
const adresse = (u) => new URL(u).host || decodeURI(u).split('/').slice(-2).join('/');
let etat = null, affiches = {}, dernier = '', liberation = 0;
const choisi = () => anneau.jeux[anneau.i];
const anneau = new Anneau($('jeux'), {
  choisir(j, i) {
    $('nom').textContent = j.nom;
    $('nom').classList.toggle('long', j.nom.length > 20);
    $('ou').textContent = adresse(j.url);
    $('oter').setAttribute('aria-label', tr('Retirer {0}', j.nom));
    localStorage.setItem('choix', j.url);
    [...$('icones').children].forEach((b, n) => { if (n === i) { b.setAttribute('aria-current', 'true'); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } else b.removeAttribute('aria-current'); });
  },
  lancer(j, b) {
    $('erreur').hidden = true;
    if (!etat.animations || B.classList.contains('lance')) return nav.envoyer('aller', j.url);
    B.classList.add('lance');
    anneau.ouvrir(b);
    setTimeout(() => nav.envoyer('aller', j.url), 400);
    setTimeout(atterrir, 1500);
  },
  lisible: (src) => nav.icone(src),
});
function atterrir() {
  B.classList.remove('lance');
  anneau.fermer();
}
function remplir(jeux) {
  const garde = localStorage.getItem('choix');
  let i = jeux.findIndex((j) => j.url === garde);
  if (i < 0) i = Math.max(0, garde ? Math.min(anneau.i, jeux.length - 1) : jeux.findIndex((j) => affiches[j.url]?.image));
  $('icones').replaceChildren(...jeux.map((j, n) => {
    const lettre = () => el('i', { textContent: (j.nom || '?')[0].toLocaleUpperCase() });
    let x = lettre();
    if (j.icone) { x = el('img', { src: j.icone, alt: '' }); x.onerror = () => x.replaceWith(lettre()); }
    const b = el('button', { title: j.nom, tabIndex: -1 }, x);
    b.setAttribute('aria-label', j.nom);
    b.onclick = () => anneau.aller(n);
    return b;
  }));
  anneau.afficher(jeux.map((j) => ({ ...j, affiche: affiches[j.url]?.image, teinte: affiches[j.url]?.teinte })), i);
  B.classList.toggle('sansjeu', !jeux.length);
}

function afficher(s) {
  etat = s;
  if (s.langue !== langue) { traduire(s.langue); dernier = ''; }
  H.classList.toggle('anime', s.animations);
  if (s.enJeu && !B.classList.contains('joue')) atterrir();
  B.classList.toggle('joue', s.enJeu);
  $('debloquer').hidden = !s.bloquee;
  $('debloquer').firstChild.textContent = $('debloquer').title = tr('Fenêtre bloquée : {0}', s.bloquee);
  if (!s.enJeu) { ecouterManette(); clearTimeout(liberation); liberation = 0; anneau.gl?.reprendre(); }
  else liberation ||= setTimeout(() => anneau.gl?.liberer(), 3000); // après l'animation de lancement
  document.title = s.titre || 'Navgames';
  $('retour').disabled = !s.retour;
  $('recharger').textContent = s.charge ? '…' : '↻';
  if (document.activeElement !== $('adresse')) $('adresse').value = s.url;
  $('favori').textContent = s.favori ? '★' : '☆';
  $('favori').classList.toggle('oui', s.favori);
  $('favori').title = tr(s.favori ? 'Retirer de mes jeux' : 'Ajouter à mes jeux');
  $('favori').setAttribute('aria-label', $('favori').title);
  $('echelle').value = String(s.echelle);
  for (const c of document.querySelectorAll('[data-cle]')) c.type === 'checkbox' ? c.checked = s[c.dataset.cle] : c.value = c.dataset.cle === 'langue' ? s.choixLangue : s[c.dataset.cle];
  $('relance').hidden = !s.redemarrer;
  $('maj').hidden = !s.maj;
  $('maj').firstChild.textContent = tr('La version {0} est prête. Elle s\'installera à la fermeture.', s.maj);
  $('version').textContent = s.version;
  $('version-complete').textContent = 'Navgames ' + s.version;
  $('suivi').textContent = s.maj ? tr('La version {0} est prête. Elle s\'installera à la fermeture.', s.maj) : s.suivi?.version ? tr('Téléchargement de la version {0}…', s.suivi.version)
    : s.suivi ? tr({ cherche: 'Recherche en cours…', ajour: 'Navgames est à jour.', erreur: 'Recherche impossible. Vérifiez votre connexion, puis réessayez.' }[s.suivi]) : '';
  $('chercher').textContent = tr(s.maj ? 'Installer maintenant' : 'Chercher une mise à jour');
  $('chercher').hidden = !s.majPossible;
  $('chercher').disabled = s.suivi === 'cherche' || !!s.suivi?.version;
  $('vide').hidden = s.jeux.length > 0;
  const cle = JSON.stringify(s.jeux);
  if (cle !== dernier) { dernier = cle; remplir(s.jeux); }
  // Un jeu ouvert par son adresse devient le jeu choisi s'il est dans la liste : la barre prend sa couleur.
  const i = s.enJeu ? s.jeux.findIndex((j) => j.url === s.url) : -1;
  if (i >= 0 && i !== anneau.i) anneau.aller(i);
}

$('f').onsubmit = (e) => { e.preventDefault(); $('erreur').hidden = true; nav.envoyer('aller', $('adresse').value); $('adresse').blur(); };
$('adresse').onfocus = () => $('adresse').select();
for (const id of ['accueil', 'retour', 'recharger', 'favori', 'plein', 'relancer', 'installer', 'debloquer']) $(id).onclick = () => nav.envoyer(id);
$('jouer').onclick = () => anneau.lancer(choisi(), anneau.cartes[anneau.i]);
$('oter').onclick = () => nav.envoyer('retirer', choisi().url);
$('avant').onclick = () => anneau.pas(-1);
$('apres').onclick = () => anneau.pas(1);
const mesurer = async () => { const mo = await nav.cache(); $('taille').textContent = tr('Cache : {0} Mo. Le vider ne touche pas aux sauvegardes.', mo); };
$('ouvrir-reglages').onclick = () => { $('reglages').showModal(); mesurer(); };
$('ouvrir-decouvrir').onclick = () => $('decouvrir').showModal();
for (const d of document.querySelectorAll('dialog')) {
  d.querySelector('.fermer').onclick = () => d.close();
  d.onclick = (e) => { const r = d.getBoundingClientRect(); if (e.target === d && (e.clientX < r.left || e.clientX > r.right)) d.close(); }; // clic à côté
}
async function effacer(tout) {
  for (const id of ['vider', 'effacer']) $(id).disabled = true;
  try { await nav.effacer(tout); await mesurer(); } finally { for (const id of ['vider', 'effacer']) $(id).disabled = false; }
}
$('vider').onclick = () => effacer(false);
$('effacer').onclick = () => $('confirmer').showModal();
$('effacer-oui').onclick = () => { $('confirmer').close(); effacer(true); };
document.addEventListener('keydown', (e) => {
  if (etat?.enJeu || document.querySelector('dialog[open]') || e.target.matches('input,select') || e.ctrlKey || e.altKey) return;
  if (e.key === 'ArrowLeft') anneau.pas(-1);
  else if (e.key === 'ArrowRight') anneau.pas(1);
  else if (e.key === 'Enter' && !e.target.closest('button') && choisi()) $('jouer').click();
  else return;
  e.preventDefault();
});
$('chercher').onclick = () => nav.envoyer(etat.maj ? 'installer' : 'chercher');
$('echelle').onchange = () => nav.envoyer('echelle', $('echelle').value);
for (const c of document.querySelectorAll('[data-cle]')) c.onchange = () => nav.envoyer('regler', c.dataset.cle, c.type === 'checkbox' ? c.checked : c.value);

// ---------- Manette ----------
// Lue seulement à l'accueil, et seulement s'il y en a une.
const manettes = () => navigator.getGamepads().filter((m) => m?.connected);
let minuteur = 0, avant = null, tenu = 0;
function ecouterManette() {
  const la = manettes().length > 0;
  $('manette').hidden = !la;
  if (la && !minuteur && !etat?.enJeu) { avant = null; nav.envoyer('manette'); minuteur = setInterval(lireManette, 30); }
}
function lireManette() {
  const m = manettes();
  if (!m.length || etat?.enJeu) { clearInterval(minuteur); minuteur = 0; $('manette').hidden = !m.length; return; }
  const b = (n) => m.some((x) => x.buttons[n]?.pressed), axe = (n, s) => m.some((x) => x.axes[n] * s > 0.6);
  const s = { gauche: b(14) || b(4) || axe(0, -1), droite: b(15) || b(5) || axe(0, 1), haut: b(12) || axe(1, -1), bas: b(13) || axe(1, 1), a: b(0), b: b(1), y: b(3) };
  const neuf = (k) => s[k] && avant && !avant[k], sens = ['gauche', 'droite', 'haut', 'bas'].find((k) => s[k]); // avant === null : touche déjà tenue en arrivant, ignorée
  const t = performance.now();
  let va = sens && neuf(sens);
  if (va) tenu = t + 400;
  else if (sens && avant && t > tenu) { va = true; tenu = t + 170; } // maintenu : répète
  const a = neuf('a'), retour = neuf('b'), y = neuf('y');
  if (!avant) tenu = t + 400;
  avant = s;
  if (!document.hasFocus()) return;
  const d = [...document.querySelectorAll('dialog[open]')].at(-1);
  if (d) {
    const liste = [...d.querySelectorAll('button,input,select')].filter((e) => !e.disabled && e.offsetParent), i = liste.indexOf(document.activeElement);
    if (va) liste[(i + (sens === 'haut' || sens === 'gauche' ? -1 : 1) + liste.length) % liste.length]?.focus({ focusVisible: true });
    else if (a && i >= 0) liste[i].click();
    else if (retour) d.close();
  } else if (va && sens === 'gauche') anneau.pas(-1);
  else if (va && sens === 'droite') anneau.pas(1);
  else if (a && choisi()) $('jouer').click();
  else if (y) $('decouvrir').showModal();
}
addEventListener('gamepadconnected', ecouterManette);

nav.surErreur((m) => { atterrir(); $('erreur').textContent = m; $('erreur').hidden = false; });
nav.surAffiche((url, image) => { affiches[url] = { image }; anneau.changerAffiche(url, image); });
Promise.all([nav.affiches(), nav.etat()]).then(([a, s]) => {
  affiches = a;
  afficher(s);
  nav.surEtat(afficher);
  requestAnimationFrame(() => requestAnimationFrame(() => anneau.deplier())); // le mur se déplie une fois, à l'ouverture
});
