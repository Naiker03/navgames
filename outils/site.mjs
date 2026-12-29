// Reporte sur le site la version, la taille et l'empreinte de l'installateur qui vient d'être créé.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
const r = path.join(import.meta.dirname, '..');
const { version } = JSON.parse(fs.readFileSync(path.join(r, 'package.json'), 'utf8'));
const f = fs.readFileSync(path.join(r, 'dist/Installer-NavigateurJeux.exe'));
const sha = crypto.createHash('sha256').update(f).digest('hex'), mo = String(Math.round(f.length / 1e6));
const page = path.join(r, 'docs/index.html');
if (fs.existsSync(page)) {
  let h = fs.readFileSync(page, 'utf8');
  for (const [cle, v] of [['version', version], ['taille', mo], ['empreinte', sha]]) h = h.replace(new RegExp(`(data-${cle}>)[^<]*`, 'g'), `$1${v}`);
  fs.writeFileSync(page, h);
}
console.log(version, mo + ' Mo', sha);
