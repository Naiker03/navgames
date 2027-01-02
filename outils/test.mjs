// Vérifie le navigateur de bout en bout sur des pages locales. node outils/test.mjs [dossier de captures] [--sans-charge] [--exe=chemin] [--langue=en] [--partie=base|local] [--page=adresse à essayer]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const racine = path.join(import.meta.dirname, '..');
const page = (boucles) => `<!DOCTYPE html><title>Essai</title><style>body{margin:0;overflow:hidden}canvas{width:100vw;height:100vh;display:block}</style><canvas id=c></canvas><script>
const c=document.getElementById('c'),g=c.getContext('webgl2');function t(){c.width=innerWidth*devicePixelRatio;c.height=innerHeight*devicePixelRatio;g.viewport(0,0,c.width,c.height)}onresize=t;t();
const p=g.createProgram();for(const [k,s] of [[g.VERTEX_SHADER,'#version 300 es\\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0,1);}'],[g.FRAGMENT_SHADER,'#version 300 es\\nprecision highp float;uniform float t;out vec4 o;void main(){float a=gl_FragCoord.x*.01+t;for(int i=0;i<${boucles};i++)a=sin(a*1.1+gl_FragCoord.y*.001);o=vec4(a,.3,.5,1);}']]){const x=g.createShader(k);g.shaderSource(x,s);g.compileShader(x);g.attachShader(p,x)}
g.linkProgram(p);g.useProgram(p);const u=g.getUniformLocation(p,'t');(function f(n){g.uniform1f(u,n/1000);g.drawArrays(g.TRIANGLES,0,3);requestAnimationFrame(f)})(0)</script>`;
const serveur = (f) => new Promise((r) => { const s = http.createServer((q, a) => { a.setHeader('content-type', 'text/html'); a.end(f(q.url)); }).listen(0, '127.0.0.1', () => r(s)); });
const sJeu = await serveur((u) => page(u === '/lourd' ? 20000 : 10));
const pJeu = sJeu.address().port;
const sPortail = await serveur(() => `<!DOCTYPE html><title>Portail</title><style>body{margin:0}iframe{border:0;width:100vw;height:100vh}</style><iframe src="http://localhost:${pJeu}/leger"></iframe>`);
const partie = process.argv.find((a) => a.startsWith('--partie='))?.slice(9);
const port = partie === 'local' ? 9951 : 9950, profil = fs.mkdtempSync(path.join(os.tmpdir(), 'nj-test-'));
const opt = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
// Réglages d'une ancienne version : les nouveaux jeux s'ajoutent, sauf celui retiré par l'utilisateur (3D) ; la page qui n'est plus un jeu s'en va.
if (partie === 'local') fs.writeFileSync(path.join(profil, 'reglages.json'), JSON.stringify({ jeux: [{ url: 'https://example.com/', nom: 'Ancien' }, { url: 'https://naiker03.github.io/apes-strong-together/', nom: 'Apes' }, { url: 'https://naiker03.github.io/debout-la-ruche/', nom: 'Ruche' }], animations: true, stable: true, proposes: ['https://naiker03.github.io/bizim-bakkal-3d/', 'https://naiker03.github.io/debout-la-ruche/'] }));
const exe = opt('exe'), langue = opt('langue') || 'fr', captures = process.argv.slice(2).find((a) => !a.startsWith('--'));
const proc = spawn(exe || path.join(racine, 'node_modules/electron/dist/electron.exe'), [`--remote-debugging-port=${port}`, `--user-data-dir=${profil}`, `--lang=${langue}`, '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', ...(exe ? [] : [racine])]);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let rate = 0, dernierAppel = '';
const verifier = (nom, ok, info = '') => { console.log(ok ? 'OK   ' : 'ÉCHEC', nom, info); if (!ok) rate++; };
const cibles = async () => (await fetch(`http://127.0.0.1:${port}/json`)).json();
async function brancher(filtre) {
  let c;
  for (let i = 0; i < 40 && !c; i++) { await pause(200); c = (await cibles().catch(() => [])).find(filtre); }
  if (!c) throw new Error('cible absente : ' + filtre);
  const ws = new WebSocket(c.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let id = 0; const att = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); att.get(d.id)?.(d); };
  const cdp = (method, params = {}) => { dernierAppel = method + ' ' + (params.expression || '').slice(0, 120); return new Promise((r) => { att.set(++id, r); ws.send(JSON.stringify({ id, method, params })); }); };
  const js = async (e) => { const r = await cdp('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.result.exceptionDetails) throw new Error(e + ' → ' + r.result.exceptionDetails.exception?.description); return r.result.result.value; };
  return { cdp, js };
}
const HUD = "[...document.documentElement.children].find(e=>e.tagName==='DIV')?.textContent||''";
const capture = async (c, nom) => { if (captures) fs.writeFileSync(path.join(captures, nom), Buffer.from((await c.cdp('Page.captureScreenshot')).result.data, 'base64')); };
setTimeout(() => { console.log('ÉCHEC trop long, après :', dernierAppel); spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F']).on('exit', () => process.exit(1)); }, 75000).unref();
try {
  const ui = await brancher((t) => t.url.includes('ui.html'));
  await pause(600);
  if (partie === 'local') { const n = await ui.js("[...document.querySelectorAll('.jeu')].map(e=>e.getAttribute('aria-label')).join()"); verifier('anciens réglages gardés', n === 'Ancien,Apes,Bizim Bakkal 2D,Dolmuş Express,Le Dernier Phare,Okey Dokey', n); }
  else verifier('accueil', await ui.js("document.querySelectorAll('.jeu').length===7&&[...document.querySelectorAll('.jeu .affiche')].filter(i=>i.naturalWidth===1280).length===6&&[...document.querySelectorAll('#icones img')].filter(i=>i.naturalWidth===96).length===6"));
  const LANGUES = createRequire(import.meta.url)('../src/langues.js');
  const titre = () => ui.js("document.querySelector('h1').textContent"), choisir = async (l) => { await ui.js(`(()=>{const s=document.querySelector('[data-cle=langue]');s.value='${l}';s.onchange()})()`); await pause(120); };
  verifier('langue du PC', await titre() === (langue === 'fr' ? 'Mes jeux' : LANGUES[langue]['Mes jeux']), await titre());
  const aller = (u) => ui.js(`document.getElementById('adresse').value=${JSON.stringify(u)};document.getElementById('f').requestSubmit()`);
  const version = JSON.parse(fs.readFileSync(path.join(racine, 'package.json'), 'utf8')).version;
  verifier('version affichée', await ui.js("document.getElementById('version').textContent+document.getElementById('version-complete').textContent") === version + 'Navgames ' + version);
  if (partie !== 'local') {
  const rates = [];
  await ui.js("document.getElementById('ouvrir-reglages').click()");
  for (const l of Object.keys(LANGUES)) {
    await choisir(l);
    const e = await ui.js("({t:document.querySelector('h1').textContent,b:document.body.innerText,l:document.documentElement.lang,d:Math.max(document.documentElement.scrollWidth-innerWidth,...[...document.querySelectorAll('button,dialog')].map(b=>b.scrollWidth-b.clientWidth-1))})");
    if (e.t !== LANGUES[l]['Mes jeux'] || e.l !== l || e.d > 0 || /Réglages|Bloquer|Moteur|cliquez|Fermer|Jouer\b/.test(e.b)) rates.push(l);
    if (l === 'ar' || l === 'ja') await capture(ui, `accueil-${l}.png`);
  }
  verifier('les 16 langues', !rates.length, rates.join());
  await choisir('auto');
  await ui.js("document.getElementById('fermer-reglages').click()");
  await capture(ui, `accueil-${langue}.png`);
  await aller(`http://127.0.0.1:${pJeu}/leger`);
  const jeu = await brancher((t) => t.url.includes('/leger'));
  await pause(2500);
  verifier('compteur affiché', /\d+×\d+/.test(await jeu.js(HUD)), (await jeu.js(HUD)).replace(/\s+/g, ' '));
  verifier('page isolée', await jeu.js("typeof require==='undefined'&&typeof process==='undefined'&&typeof nav==='undefined'"));
  verifier('fenêtre surgissante bloquée', await jeu.js("window.open('https://example.com')===null"));
  const agent = await jeu.js('navigator.userAgent'); verifier('identité Chrome', !/Electron|avigateur|avgames/i.test(agent), agent.slice(-50));
  const l1 = await jeu.js('c.width');
  await ui.js("const e=document.getElementById('echelle');e.value='0.5';e.onchange()"); await pause(500);
  verifier('échelle 50 %', Math.abs(await jeu.js('c.width') - l1 / 2) <= 1, `${l1} → ${await jeu.js('c.width')}`);
  await ui.js("document.getElementById('echelle').value='auto';document.getElementById('echelle').onchange()"); await pause(500);
  verifier('retour auto', await jeu.js('c.width') === l1);
  await ui.js("document.getElementById('favori').click()"); await pause(300);
  const h = await jeu.js('innerHeight');
  await ui.js("document.getElementById('plein').click()"); await pause(1500);
  verifier('plein écran', await jeu.js('innerHeight===screen.height'), `${h} → ${await jeu.js('innerHeight')}`);
  // Vraie touche Windows, envoyée seulement si notre fenêtre est au premier plan.
  const frappe = await new Promise((r) => { let o = ''; const q = spawn('powershell', ['-NoProfile', '-Command', `Add-Type -Namespace W -Name U -MemberDefinition '[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p); [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);'; $p=0; [void][W.U]::GetWindowThreadProcessId([W.U]::GetForegroundWindow(), [ref]$p); if ($p -eq ${proc.pid}) { [W.U]::keybd_event(0x7A,0,0,[UIntPtr]::Zero); [W.U]::keybd_event(0x7A,0,2,[UIntPtr]::Zero); 'envoyee' } else { 'autre fenetre au premier plan' }`]); q.stdout.on('data', (x) => { o += x; }); q.on('exit', () => r(o.trim())); });
  await pause(1500);
  if (frappe === 'envoyee') verifier('sortie avec F11', await jeu.js('innerHeight') === h);
  else { console.log('SAUTÉ sortie avec F11 :', frappe); await jeu.js('document.documentElement.requestFullscreen()'); await jeu.js('document.exitFullscreen()'); await pause(1500); }
  await jeu.js('document.documentElement.requestFullscreen()'); await pause(1500);
  verifier('plein écran demandé par le jeu', await jeu.js('innerHeight===screen.height'));
  await jeu.js('document.exitFullscreen()'); await pause(1500);
  verifier('puis retour', await jeu.js('innerHeight') === h);
  await ui.js("document.getElementById('accueil').click()"); await pause(600);
  verifier('accueil ferme le jeu', !(await cibles()).some((t) => t.url.includes('/leger')));
  verifier('affiche du favori', await ui.js("(()=>{const i=document.querySelector('.jeu[aria-current] .affiche');return !!i&&i.src.startsWith('data:image/jpeg')&&i.naturalWidth===1280})()"));
  verifier('favori gardé', await ui.js("document.querySelectorAll('.jeu').length===8"));

  await aller(`http://127.0.0.1:${sPortail.address().port}/`);
  const cadre = await brancher((t) => t.type === 'iframe' && t.url.includes('/leger')); await pause(2500);
  verifier('jeu en iframe : compteur', /\d+×\d+/.test(await cadre.js(HUD)));
  await ui.js("document.getElementById('echelle').value='0.75';document.getElementById('echelle').onchange()"); await pause(500);
  verifier('jeu en iframe : échelle', Math.abs(await cadre.js('devicePixelRatio') - 0.75) < 0.01);
  await ui.js("document.getElementById('accueil').click()"); await pause(500);

  if (!process.argv.includes('--sans-charge')) {
  await aller(`http://localhost:${pJeu}/lourd`);
  const lourd = await brancher((t) => t.url.includes('/lourd')); 
  const suivi = [];
  for (let i = 0; i < 9; i++) { await pause(3000); suivi.push((await lourd.js(HUD)).match(/^\d+|\d+(?= %$)/g)?.join('@')); }
  verifier('auto : baisse et gagne', parseInt(suivi.at(-1)) > parseInt(suivi[0]) * 1.2, suivi.join('  '));
  await ui.js("document.getElementById('accueil').click()"); await pause(300);
  }
  }
  if (partie !== 'base') {
  // Mur d'écrans : clavier, tour complet, lancement animé.
  const touche = async (key) => { for (const type of ['rawKeyDown', 'keyUp']) await ui.cdp('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: { ArrowLeft: 37, ArrowRight: 39 }[key] }); };
  const nom = () => ui.js("document.getElementById('nom').textContent");
  await ui.js('anneau.aller(0)'); await touche('ArrowRight');
  const n1 = await nom(); await touche('ArrowLeft'); await touche('ArrowLeft');
  verifier('flèches du clavier', n1 === 'Apes' && await nom() === 'Okey Dokey', `${n1}, ${await nom()}`);
  const lum = await ui.js("document.documentElement.style.getPropertyValue('--lum')"); await ui.js('anneau.aller(4)');
  verifier('la lumière suit le jeu', lum !== await ui.js("document.documentElement.style.getPropertyValue('--lum')"));
  await pause(800);
  await ui.js("anneau.cartes[4].click()");
  const phare = await brancher((t) => t.url === 'https://naiker03.github.io/dernier-phare/'); await pause(1200);
  for (let i = 0; i < 30 && !await phare.js("document.title"); i++) await pause(200); // vrai site : le réseau peut être lent
  const lance = `${await phare.js("document.title+'/'+document.readyState")} ${await ui.js("document.body.className")}`;
  verifier('lancement depuis le mur', /^[^/]+\/\w+ joue$/.test(lance), lance);
  await ui.js("document.getElementById('accueil').click()"); await pause(600);
  verifier('retour au mur', await ui.js("document.body.className===''&&anneau.i===4&&anneau.cartes[4].style.transform===''"));
  // Jeu enregistré sur le PC.
  const local = path.join(profil, 'mon jeu é'); fs.mkdirSync(local);
  fs.writeFileSync(path.join(local, 'essai.js'), "document.title='Local';window.pret=1");
  for (const n of ['index', 'deux']) fs.writeFileSync(path.join(local, n + '.html'), '<!DOCTYPE html><meta charset=utf-8><title>x</title><script src="essai.js"></script>');
  const fichier = pathToFileURL(path.join(local, 'index.html')).href;
  for (const [nom, u] of [['file:///', fichier], ['chemin entre guillemets', `"${path.join(local, 'index.html')}"`]]) {
    await aller(u); const f = await brancher((t) => t.url === fichier); await pause(500);
    verifier('fichier du PC : ' + nom, await f.js('window.pret===1'));
    if (nom === 'file:///') {
      await ui.js("document.getElementById('echelle').value='0.5';document.getElementById('echelle').onchange()"); await pause(400);
      verifier('fichier du PC : échelle', Math.abs(await f.js('devicePixelRatio') - 0.5) < 0.01);
      await ui.js("document.getElementById('favori').click()"); await pause(300);
      verifier('fichier du PC : favori', (await ui.js("document.getElementById('ou').textContent")) === 'mon jeu é/index.html', await ui.js("document.getElementById('ou').textContent"));
      await f.js("location.href='deux.html'"); await brancher((t) => t.url.endsWith('/deux.html'));
    }
    await ui.js("document.getElementById('accueil').click()"); await pause(400);
  }
  await aller(`http://127.0.0.1:${pJeu}/leger`);
  const site = await brancher((t) => t.url.includes('/leger')); await pause(500);
  // Rythme stable : ordre des images et annulation respectés, puis cadence régulière quand le calcul dépasse un rafraîchissement.
  const ordre = await site.js("new Promise(r=>{const o=[];requestAnimationFrame(()=>{o.push(1);cancelAnimationFrame(x);requestAnimationFrame(()=>{o.push(4);r(o.join())})});const x=requestAnimationFrame(()=>o.push(2));requestAnimationFrame(()=>o.push(3))})");
  verifier('rythme stable : ordre', ordre === '1,3,4', ordre);
  await ui.js("document.getElementById('echelle').value='1';document.getElementById('echelle').onchange()");
  await site.js("(function f(){requestAnimationFrame(f);const z=performance.now()+1300/(window.hz||165);while(performance.now()<z);})()"); await pause(10000);
  const [moy, pire] = (await site.js(HUD)).match(/^(\d+).*?bas (\d+)/).slice(1).map(Number);
  verifier('rythme stable : régulier', pire >= moy * 0.93, `${moy} i/s, 1 % bas ${pire}`);
  verifier('mur libéré pendant le jeu', await ui.js("!anneau.gl||anneau.gl.perdu===true"));
  await site.js(`location.href=${JSON.stringify(fichier)}`).catch(() => {}); await pause(800);
  verifier('un site ne peut pas ouvrir un fichier', (await cibles()).some((t) => t.url.includes('/leger')) && !(await cibles()).some((t) => t.url === fichier));
  await ui.js("document.getElementById('accueil').click()"); await pause(400);
  for (const u of ['file://serveur/x/index.html', 'file:///C:/Windows/win.ini']) {
    await aller(u); await pause(400);
    verifier('refusé : ' + u, !(await cibles()).some((t) => t.url.startsWith('file:') && !t.url.includes('ui.html')) && await ui.js("!document.getElementById('erreur').hidden"));
  }
  const reel = opt('page');
  if (reel) { await aller(reel); const p = await brancher((t) => t.url === reel); await pause(2500); verifier('page demandée', true, await p.js("document.title+' | '+document.body.innerText.slice(0,150)")); await capture(p, 'page.png'); await ui.js("document.getElementById('accueil').click()"); await pause(400); }
  }
  await aller('http://127.0.0.1:9/'); await pause(1500);
  verifier('adresse morte : message', await ui.js("!document.getElementById('erreur').hidden"), await ui.js("document.getElementById('erreur').textContent"));
} catch (e) { verifier('exécution', false, e.stack); }
await new Promise((r) => spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F']).on('exit', r));
sJeu.closeAllConnections(); sPortail.closeAllConnections(); sJeu.close(); sPortail.close();
await pause(500);
fs.rmSync(profil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
console.log(rate ? `${rate} échec(s)` : 'Tout passe'); process.exit(rate ? 1 : 0);
