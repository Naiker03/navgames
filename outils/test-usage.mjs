// Vérifie la fermeture, le rechargement, la résolution par jeu, le mode auto, les fenêtres bloquées, la manette et l'effacement. node outils/test-usage.mjs [dossier de captures] [--partie=fermeture|jeu|auto|accueil]
// Sans --partie, les quatre tournent en même temps, chacune avec son profil.
// Profil neuf, pages locales. La charge est simulée par le processeur : la carte graphique ne travaille presque pas.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
const racine = path.join(import.meta.dirname, '..'), captures = process.argv.slice(2).find((a) => !a.startsWith('--'));
const partie = process.argv.find((a) => a.startsWith('--partie='))?.slice(9);
if (!partie) {
  const codes = await Promise.all(['fermeture', 'jeu', 'auto', 'accueil'].map((p) => new Promise((r) => spawn(process.execPath, [import.meta.filename, ...(captures ? [captures] : []), '--partie=' + p], { stdio: 'inherit' }).on('exit', r))));
  process.exit(codes.some(Boolean) ? 1 : 0);
}
const PAGES = {
  '/sauve': "addEventListener('beforeunload',()=>localStorage.setItem('avant','1'));addEventListener('pagehide',()=>localStorage.setItem('cache',String(1+ +(localStorage.getItem('cache')||0))))",
  '/fige': "addEventListener('beforeunload',()=>localStorage.setItem('x','1'))",
  '/bloque': "addEventListener('beforeunload',e=>{e.preventDefault();e.returnValue='x'})",
  // Durée de calcul par image, en ms à pleine résolution ; elle suit le nombre de points.
  '/lent': 'const pleine=innerWidth*innerHeight;(function f(){requestAnimationFrame(f);const z=performance.now()+30*c.width*c.height/pleine;while(performance.now()<z);})()',
  '/fluide': '(function f(){requestAnimationFrame(f);const z=performance.now()+9;while(performance.now()<z);})()',
};
const serveur = http.createServer((q, a) => { a.setHeader('content-type', 'text/html'); a.end(`<!DOCTYPE html><title>${q.url}</title><style>body{margin:0;overflow:hidden}canvas{width:100vw;height:100vh;display:block}</style><canvas id=c></canvas><script>const t=()=>{c.width=innerWidth*devicePixelRatio;c.height=innerHeight*devicePixelRatio};onresize=t;t();${PAGES[q.url] || ''}</script>`); });
await new Promise((r) => serveur.listen(0, '127.0.0.1', r));
const hote = `127.0.0.1:${serveur.address().port}`, base = `http://${hote}`;
const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'nj-usage-'));
fs.writeFileSync(path.join(profil, 'reglages.json'), JSON.stringify({ animations: false }));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let lancements = 0, rate = 0, proc, port, portNode, etape = '';
const verifier = (nom, ok, info = '') => { console.log(ok ? 'OK   ' : 'ÉCHEC', `[${partie}]`, nom, info); if (!ok) rate++; };
function lancer() {
  port = 9300 + 10 * ['fermeture', 'jeu', 'auto', 'accueil'].indexOf(partie) + lancements++; portNode = port + 400;
  proc = spawn(path.join(racine, 'node_modules/electron/dist/electron.exe'), [`--inspect=${portNode}`, `--remote-debugging-port=${port}`, `--user-data-dir=${profil}`, '--lang=fr', '--fenetre', '--mute-audio', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-features=CalculateNativeWinOcclusion', racine], { stdio: 'ignore' });
}
const cibles = async () => (await fetch(`http://127.0.0.1:${port}/json`)).json();
async function brancher(filtre, p = port) {
  let c;
  for (let i = 0; i < 50 && !c; i++) { await pause(200); c = (await fetch(`http://127.0.0.1:${p}/json`).then((r) => r.json()).catch(() => [])).find(filtre); }
  if (!c) throw new Error('cible absente : ' + filtre);
  const ws = new WebSocket(c.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let id = 0; const att = new Map(), contextes = []; ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === 'Runtime.executionContextCreated') contextes.push(d.params.context); att.get(d.id)?.(d); };
  const cdp = (method, params = {}) => new Promise((r) => { att.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (e, plus = {}) => { etape = e.slice(0, 100); const r = await cdp('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true, userGesture: true, ...plus }); if (r.result.exceptionDetails) throw new Error(e + ' → ' + r.result.exceptionDetails.exception?.description); return r.result.result.value; };
  return { cdp, js, contextes, fermer: () => ws.close() };
}
const attendre = async (f, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await pause(150); } return false; };
const tuer = () => new Promise((r) => spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F']).on('exit', r));
setTimeout(async () => { console.log('ÉCHEC trop long, après :', etape); await tuer(); process.exit(1); }, 110000).unref();
const HUD = "[...document.documentElement.children].find(e=>e.tagName==='DIV')?.textContent||''";
try {
  lancer();
  let ui = await brancher((t) => t.url.includes('ui.html'));
  await pause(600);
  const aller = async (u) => { await ui.js(`document.getElementById('adresse').value=${JSON.stringify(base + u)};document.getElementById('f').requestSubmit()`); const j = await brancher((t) => t.url === base + u); await pause(400); return j; };
  const clic = (id) => ui.js(`document.getElementById('${id}').click()`);
  const ouvert = async (u) => (await cibles()).some((t) => t.url === base + u);
  const accueil = async (u) => { await clic('accueil'); return attendre(async () => !(await ouvert(u))); };
  const photo = async (nom) => { if (captures) fs.writeFileSync(path.join(captures, nom), Buffer.from((await ui.cdp('Page.captureScreenshot')).result.data, 'base64')); };

  const noeud = await brancher(() => true, portNode);
  const principal = (e) => noeud.js(`(()=>{const {webContents,BrowserWindow}=process.getBuiltinModule('module').createRequire(${JSON.stringify(path.join(racine, 'src/main.js'))})('electron');${e}})()`);
  let j;

  if (partie === 'fermeture') {
  await aller('/sauve'); await accueil('/sauve');
  j = await aller('/lire');
  verifier('Accueil laisse le jeu sauvegarder', await j.js("localStorage.avant==='1'&&localStorage.cache==='1'"), await j.js('JSON.stringify(localStorage)'));
  j = await aller('/bloque'); await j.js('window.marque=1');
  await clic('recharger');
  verifier('recharger malgré « Voulez-vous quitter ? »', await attendre(() => j.js('window.marque===undefined').catch(() => false)));
  await j.js('1'); await ui.js(`document.getElementById('adresse').value='${base}/lire';document.getElementById('f').requestSubmit()`);
  verifier('changer d\'adresse malgré la question', await attendre(() => ouvert('/lire')));
  j = await aller('/bloque'); await j.js('1');
  verifier('Accueil malgré la question', await accueil('/bloque'));
  j = await aller('/fige'); await j.js('1'); j.js('for(;;);').catch(() => {}); await pause(300);
  const t0 = Date.now(), vivant = () => principal("return webContents.getAllWebContents().some(w=>!w.isDestroyed()&&w.getURL().includes('/fige'))");
  await clic('accueil'); verifier('un jeu figé se ferme quand même', await attendre(async () => !(await vivant())), `${Date.now() - t0} ms`);

  // Fermer la fenêtre pendant une partie
  j = await aller('/sauve'); await j.js('localStorage.clear()');
  const fini = new Promise((r) => proc.on('exit', () => r(true)));
  await principal("const w=BrowserWindow.getAllWindows().find(w=>!w.getParentWindow());setTimeout(()=>w.close(),500)"); // comme la croix de Windows
  noeud.fermer(); // un débogueur branché empêche le programme de se terminer
  const quitte = await Promise.race([fini, pause(7000).then(() => false)]);
  verifier('fermer la fenêtre quitte bien', quitte);
  if (!quitte) await tuer();
  lancer(); ui = await brancher((t) => t.url.includes('ui.html')); await pause(600);
  j = await aller('/lire'); verifier('et laisse le jeu sauvegarder', await j.js("localStorage.avant==='1'"), await j.js('JSON.stringify(localStorage)'));
  }

  if (partie === 'jeu') {
  // Résolution par jeu
  const regler = async (v) => { await ui.js(`document.getElementById('echelle').value='${v}';document.getElementById('echelle').onchange()`); await pause(300); };
  j = await aller('/jeu-a/'); await regler('0.5');
  const a1 = await j.js('devicePixelRatio'); j = await aller('/jeu-b/'); const b1 = await j.js('devicePixelRatio'); j = await aller('/jeu-a/index.html'); const a2 = await j.js('devicePixelRatio');
  verifier('résolution retenue par jeu', a1 === a2 && b1 === a1 * 2, [a1, b1, a2].join());

  // F5, envoyé par le processus principal pour passer par les raccourcis
  const f5 = () => principal(`const w=webContents.getAllWebContents().find(w=>w.getURL().includes('/jeu-a/'));for(const type of ['keyDown','keyUp'])w.sendInputEvent({type,keyCode:'F5'})`);
  await j.js("window.marque=1;window.touches=0;addEventListener('keydown',e=>{if(e.key==='F5')touches++})");
  await f5(); await pause(600);
  verifier('F5 : le jeu le reçoit, sans recharger', await j.js('marque===1&&touches===1'));
  verifier('F5 : message', await j.js("!!document.querySelector('[role=status]')?.textContent.includes('F5')"));
  await f5();
  verifier('F5 deux fois : recharge', await attendre(() => j.js('window.marque===undefined').catch(() => false)));

  // Fenêtres surgissantes
  await pause(400);
  const bloquee = () => ui.js("document.getElementById('debloquer').hidden?'':document.getElementById('debloquer').textContent");
  const pub = await j.js("window.open('https://x.doubleclick.net/')===null"); await pause(200);
  verifier('pub : bloquée sans message', pub && await bloquee() === '');
  const lien = await j.js(`window.open('${base}/lien')===null`); await pause(200);
  verifier('lien bloqué : bouton affiché', lien && (await bloquee()).includes(hote), await bloquee()); await photo('bloquee.png');
  await clic('debloquer');
  verifier('le bouton ouvre le lien', await attendre(() => ouvert('/lien')) && await bloquee() === '');
  await pause(300);
  const titres = await principal('return BrowserWindow.getAllWindows().map(w=>w.getTitle())');
  verifier('la petite fenêtre montre son site', titres.includes(hote), titres.join(' | '));
  verifier('site autorisé : reste relié au jeu', await j.js(`(()=>{window.w=window.open('${base}/suite');return !!w})()`) && await (await brancher((t) => t.url === base + '/suite')).js('!!opener'));
  verifier('connexion Firebase acceptée', await j.js("(()=>{const w=window.open('https://exemple-inexistant.firebaseapp.com/__/auth/handler');const o=!!w;w?.close();return o})()"));
  await principal("for(const w of BrowserWindow.getAllWindows())if(w.getParentWindow())w.close()");

  }
  if (partie === 'auto') {
  j = await aller('/fluide'); await pause(13000);
  verifier('auto : un jeu au-dessus de 60 garde sa netteté', / 100 %$/.test(await j.js(HUD)), (await j.js(HUD)).replace(/\s+/g, ' '));
  j = await aller('/lent'); await pause(4300); const avant = await j.js(HUD); await pause(17000); const apres = await j.js(HUD);
  verifier('auto : un jeu qui rame baisse et gagne', parseInt(apres) > parseInt(avant) * 1.2 && !/ 100 %$/.test(apres), `${avant} → ${apres}`.replace(/\s+/g, ' '));
  await accueil('/lent');

  }
  if (partie === 'accueil') {
  await aller('/sauve'); await accueil('/sauve');
  // Manette simulée
  await ui.js("window.pad={connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false}))};navigator.getGamepads=()=>[pad,null];dispatchEvent(new Event('gamepadconnected'));document.hasFocus=()=>true"); await pause(150);
  const appui = async (n) => { await ui.js(`pad.buttons[${n}].pressed=true`); await pause(120); await ui.js(`pad.buttons[${n}].pressed=false`); await pause(120); };
  await ui.js('anneau.aller(0)'); await appui(15);
  verifier('manette : jeu suivant', await ui.js('anneau.i===1') && await ui.js("!document.getElementById('manette').hidden")); await photo('accueil.png');
  await appui(3); verifier('manette : Y ouvre Découvrir', await ui.js("document.getElementById('decouvrir').open")); await photo('decouvrir.png');
  await appui(13); await appui(13); const actif = await ui.js('document.activeElement.textContent');
  await appui(1); verifier('manette : parcourt puis B ferme', /\w/.test(actif) && await ui.js("!document.getElementById('decouvrir').open"), actif);
  verifier('catalogue complet', await ui.js("document.querySelectorAll('#catalogue button').length===DECOUVRIR.flatMap(g=>g.slice(1)).length"));
  j = await aller('/manette'); await j.cdp('Runtime.enable'); await pause(200);
  const isole = j.contextes.find((c) => !c.auxData?.isDefault);
  await j.js("navigator.getGamepads=()=>[{buttons:Array.from({length:17},(_,i)=>({pressed:i===8||i===9}))}]", { contextId: isole.id });
  verifier('manette : Select + Start revient à l\'accueil', await attendre(async () => !(await ouvert('/manette'))));

  // Données
  const nombre = await ui.js("document.querySelectorAll('.jeu').length");
  await clic('ouvrir-reglages'); await pause(400); await photo('reglages.png');
  verifier('taille du cache affichée', /\d/.test(await ui.js("document.getElementById('taille').textContent")), await ui.js("document.getElementById('taille').textContent"));
  await clic('vider'); await attendre(() => ui.js("!document.getElementById('vider').disabled")); await clic('fermer-reglages');
  j = await aller('/lire'); verifier('vider le cache garde les sauvegardes', await j.js("localStorage.avant==='1'")); await accueil('/lire');
  await clic('ouvrir-reglages'); await clic('effacer'); await pause(150); await photo('confirmer.png');
  await ui.js("document.querySelector('#confirmer .fermer').click()"); await clic('effacer'); await clic('effacer-oui');
  await pause(200); await attendre(() => ui.js("!document.getElementById('effacer').disabled")); await clic('fermer-reglages');
  j = await aller('/lire'); verifier('tout effacer', await j.js('localStorage.length===0')); await accueil('/lire');
  verifier('la liste des jeux reste', await ui.js("document.querySelectorAll('.jeu').length") === nombre);
  }
} catch (e) { verifier('exécution', false, e.stack); }
await tuer(); serveur.closeAllConnections(); serveur.close(); await pause(500);
fs.rmSync(profil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
console.log(rate ? `${rate} échec(s)` : `[${partie}] tout passe`); process.exit(rate ? 1 : 0);
