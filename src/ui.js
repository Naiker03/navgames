const $ = (id) => document.getElementById(id);
const el = (t, p = {}, ...e) => { const n = Object.assign(document.createElement(t), p); n.append(...e); return n; };

const EN = !navigator.language.startsWith('fr');
const tr = (texte, ...v) => ((EN && ANGLAIS[texte]) || texte).replace(/\{(\d)\}/g, (_m, i) => v[i]);
if (EN) {
  document.documentElement.lang = 'en';
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const t = w.currentNode.data.trim(); if (ANGLAIS[t]) w.currentNode.data = w.currentNode.data.replace(t, () => ANGLAIS[t]); }
  for (const e of document.querySelectorAll('[title],[placeholder],[aria-label]')) for (const a of ['title', 'placeholder', 'aria-label']) if (e.hasAttribute(a)) e.setAttribute(a, tr(e.getAttribute(a)));
}

function carte(j) {
  const lettre = () => el('i', { textContent: (j.nom || '?')[0].toUpperCase() });
  let icone = lettre();
  if (j.icone) { icone = el('img', { src: j.icone, alt: '' }); icone.onerror = () => icone.replaceWith(lettre()); }
  const lancer = el('button', { className: 'lancer' }, icone, el('div', {}, el('b', { textContent: j.nom }), el('small', { textContent: new URL(j.url).host })));
  lancer.onclick = () => { $('erreur').hidden = true; nav.envoyer('aller', j.url); };
  const oter = el('button', { className: 'oter', textContent: '✕', title: tr('Retirer de mes jeux') });
  oter.setAttribute('aria-label', tr('Retirer {0}', j.nom));
  oter.onclick = () => nav.envoyer('retirer', j.url);
  return el('div', { className: 'jeu' }, lancer, oter);
}
let dernier = '';
function afficher(s) {
  document.title = s.titre || 'Navigateur Jeux';
  for (const id of ['recharger', 'favori', 'echelle', 'plein', 'accueil']) $(id).disabled = !s.enJeu;
  $('retour').disabled = !s.retour;
  $('recharger').textContent = s.charge ? '…' : '↻';
  if (document.activeElement !== $('adresse')) $('adresse').value = s.url;
  $('favori').textContent = s.favori ? '★' : '☆';
  $('favori').classList.toggle('oui', s.favori);
  $('favori').title = tr(s.favori ? 'Retirer de mes jeux' : 'Ajouter à mes jeux');
  $('echelle').value = String(s.echelle);
  for (const c of document.querySelectorAll('[data-cle]')) c.type === 'checkbox' ? c.checked = s[c.dataset.cle] : c.value = s[c.dataset.cle];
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
