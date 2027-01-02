// Vérifie traductions/*.txt (une phrase par ligne, même ordre partout, fr.txt sert de référence)
// puis crée src/langues.js pour l'application et docs/langues/*.js pour le site.
import fs from 'node:fs';
import path from 'node:path';
const r = path.join(import.meta.dirname, '..'), APP = 67, SITE_AUSSI = [8, 10, 14, 36, 38, 39, 40, 41, 42, 52]; // phrases de l'application reprises sur le site
const lire = (l) => fs.readFileSync(path.join(r, 'traductions', l + '.txt'), 'utf8').trim().split(/\r?\n/);
const fr = lire('fr'), app = {}, erreurs = [];
const trous = (s) => (s.match(/\{\w\}/g) || []).sort().join();
fs.mkdirSync(path.join(r, 'docs/langues'), { recursive: true });
for (const f of fs.readdirSync(path.join(r, 'traductions'))) {
  const l = f.slice(0, -4);
  if (l === 'fr') continue;
  const t = lire(l);
  if (t.length !== fr.length) { erreurs.push(`${l} : ${t.length} lignes au lieu de ${fr.length}`); continue; }
  t.forEach((x, i) => { if (!x.trim() || trous(x) !== trous(fr[i])) erreurs.push(`${l} ligne ${i + 1} : ${x}`); });
  const choix = (g) => Object.fromEntries(fr.map((k, i) => [k, t[i], i]).filter(([, , i]) => g(i)).map(([k, v]) => [k, v]));
  app[l] = choix((i) => i < APP);
  fs.writeFileSync(path.join(r, 'docs/langues', l + '.js'), 'window.T=' + JSON.stringify(choix((i) => i >= APP || SITE_AUSSI.includes(i)), null, 0) + ';\n');
}
if (erreurs.length) { console.error(erreurs.join('\n')); process.exit(1); }
fs.writeFileSync(path.join(r, 'src/langues.js'), '// Créé par outils/traduire.mjs, à ne pas modifier à la main.\nconst LANGUES = ' + JSON.stringify(app, null, 1) + ';\nif (typeof module !== \'undefined\') module.exports = LANGUES;\n');
console.log(Object.keys(app).length + 1 + ' langues, ' + fr.length + ' phrases');
