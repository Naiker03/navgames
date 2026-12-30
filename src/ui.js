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
  for (const [t, mettre] of textes) { const touche = t.match(/ \(F\d+\)$/)?.[0] || ''; mettre(tr(t.slice(0, t.length - touche.length)) + touche); }
}

function carte(j) {
  const lettre = () => el('i', { textContent: (j.nom || '?')[0].toUpperCase() });
  let icone = lettre();
  if (j.icone) { icone = el('img', { src: j.icone, alt: '' }); icone.onerror = () => icone.replaceWith(lettre()); }
  const lancer = el('button', { className: 'lancer' }, icone, el('div', {}, el('b', { textContent: j.nom }), el('small', { textContent: new URL(j.url).host || decodeURI(j.url).split('/').slice(-2).join('/') })));
  lancer.onclick = () => { $('erreur').hidden = true; nav.envoyer('aller', j.url); };
  const oter = el('button', { className: 'oter', textContent: '✕', title: tr('Retirer de mes jeux') });
  oter.setAttribute('aria-label', tr('Retirer {0}', j.nom));
  oter.onclick = () => nav.envoyer('retirer', j.url);
  return el('div', { className: 'jeu' }, lancer, oter);
}
let dernier = '';
function afficher(s) {
  if (s.langue !== langue) { traduire(s.langue); dernier = ''; }
  document.title = s.titre || 'Navigateur Jeux';
  for (const id of ['recharger', 'favori', 'echelle', 'plein', 'accueil']) $(id).disabled = !s.enJeu;
  $('retour').disabled = !s.retour;
  $('recharger').textContent = s.charge ? '…' : '↻';
  if (document.activeElement !== $('adresse')) $('adresse').value = s.url;
  $('favori').textContent = s.favori ? '★' : '☆';
  $('favori').classList.toggle('oui', s.favori);
  $('favori').title = tr(s.favori ? 'Retirer de mes jeux' : 'Ajouter à mes jeux');
  $('echelle').value = String(s.echelle);
  for (const c of document.querySelectorAll('[data-cle]')) c.type === 'checkbox' ? c.checked = s[c.dataset.cle] : c.value = c.dataset.cle === 'langue' ? s.choixLangue : s[c.dataset.cle];
  $('relance').hidden = !s.redemarrer;
  $('maj').hidden = !s.maj;
  $('maj').firstChild.textContent = tr('La version {0} est prête. Elle s\'installera à la fermeture.', s.maj);
  $('vide').hidden = s.jeux.length > 0;
  const cle = JSON.stringify(s.jeux);
  if (cle !== dernier) { dernier = cle; $('jeux').replaceChildren(...s.jeux.map(carte)); }
}
$('f').onsubmit = (e) => { e.preventDefault(); $('erreur').hidden = true; nav.envoyer('aller', $('adresse').value); $('adresse').blur(); };
$('adresse').onfocus = () => $('adresse').select();
for (const id of ['accueil', 'retour', 'recharger', 'favori', 'plein', 'relancer', 'installer']) $(id).onclick = () => nav.envoyer(id);
$('echelle').onchange = () => nav.envoyer('echelle', $('echelle').value);
for (const c of document.querySelectorAll('[data-cle]')) c.onchange = () => nav.envoyer('regler', c.dataset.cle, c.type === 'checkbox' ? c.checked : c.value);
nav.surEtat(afficher);
nav.surErreur((m) => { $('erreur').textContent = m; $('erreur').hidden = false; });
nav.etat().then(afficher);
