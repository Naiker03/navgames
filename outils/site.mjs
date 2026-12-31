// Reporte sur le site la version, la taille et l'empreinte de l'installateur qui vient d'être créé.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
const r = path.join(import.meta.dirname, '..');
const { version } = JSON.parse(fs.readFileSync(path.join(r, 'package.json'), 'utf8'));
const f = fs.readFileSync(path.join(r, 'dist/Installer-Navgames.exe'));
const sha = crypto.createHash('sha256').update(f).digest('hex'), mo = String(Math.round(f.length / 1e6));
// Le site montre le même mur d'écrans que l'application.
for (const f of ['mur-gl.js', 'anneau.js', 'anneau.css', 'icone.ico', 'affiches', 'polices']) fs.cpSync(path.join(r, 'src', f), path.join(r, 'docs', f), { recursive: true });
const jeux = createRequire(import.meta.url)('../src/mes-jeux.js').map(({ url, nom, teinte }) => ({ url, nom, teinte, affiche: `affiches/${new URL(url).pathname.split('/')[1]}.webp` }));
fs.writeFileSync(path.join(r, 'docs/jeux.js'), '// Créé par outils/site.mjs.\nconst JEUX = ' + JSON.stringify(jeux, null, 1) + ';\n');
const page = path.join(r, 'docs/index.html');
if (fs.existsSync(page)) {
  let h = fs.readFileSync(page, 'utf8');
  h = h.replace(/(data-empreinte>)[^<]*/, `$1${sha}`)
    .replace(/data-v="[^"]*" data-t="[^"]*">Gratuit\. Version [\d.]+, \d+ Mo/, `data-v="${version}" data-t="${mo}">Gratuit. Version ${version}, ${mo} Mo`);
  fs.writeFileSync(page, h);
}
console.log(version, mo + ' Mo', sha);
