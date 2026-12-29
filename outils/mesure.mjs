// Compare les images par seconde de Chrome et du navigateur, même jeu, même parcours, en plein écran.
// node outils/mesure.mjs <chrome|nav> [--echelle=1|0.75|auto] [--angle=vulkan] [--duree=12] [--profil=dossier] [--capture=x.png]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const qui = process.argv[2];
const arg = Object.fromEntries(process.argv.slice(3).map((a) => a.replace(/^--/, '').split('=')));
const URL_JEU = 'https://istanbul.fatihd.mov/';
const racine = path.join(import.meta.dirname, '..');
const profil = path.resolve(arg.profil || path.join(os.tmpdir(), 'nj-mesure'), qui);
fs.mkdirSync(profil, { recursive: true });
const port = 9300 + Math.floor(Math.random() * 600);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const commun = [`--remote-debugging-port=${port}`, `--user-data-dir=${profil}`, ...(arg.angle ? [`--use-angle=${arg.angle}`] : []), ...(arg.js ? [`--js-flags=${process.argv.find((a) => a.startsWith("--js=")).slice(5)}`] : [])];
let proc;
if (qui === 'chrome') {
  proc = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [...commun, '--no-first-run', '--no-default-browser-check', '--start-fullscreen', '--disable-features=CalculateNativeWinOcclusion', URL_JEU]);
} else {
  const e = arg.echelle || 'auto';
  fs.writeFileSync(path.join(profil, 'reglages.json'), JSON.stringify({ echelles: { 'istanbul.fatihd.mov': e === 'auto' ? e : +e } }));
  proc = spawn(path.join(racine, 'node_modules/electron/dist/electron.exe'), [...commun, racine, `--ouvrir=${URL_JEU}`, '--plein-ecran']);
}
let ws, etape = 'lancement';
const tuer = () => new Promise((r) => { if (!proc.pid) return r(); spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F']).on('exit', r); });
setTimeout(async () => { console.log(JSON.stringify({ qui, ...arg, erreur: 'trop long, bloqué à : ' + etape })); await tuer(); process.exit(1); }, 60000).unref();
try {
  let cible;
  for (let i = 0; i < 60 && !cible; i++) {
    await pause(250);
    try { cible = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.url.startsWith(URL_JEU)); } catch { /* pas encore prêt */ }
  }
  if (!cible) throw new Error('page introuvable');
  ws = new WebSocket(cible.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const att = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (att.has(d.id)) { att.get(d.id)(d); att.delete(d.id); } };
  const cdp = (method, params = {}) => new Promise((r) => { att.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expression) => { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result?.result?.value; };
  etape = 'chargement'; await cdp('Page.bringToFront');
  const t0 = Date.now();
  while (!(await js('!!(window.__e5 && __e5.hazir && !document.getElementById("go").disabled)'))) {
    if (Date.now() - t0 > 60000) throw new Error('le jeu ne se charge pas');
    await pause(250);
  }
  const chargement = (await js('performance.now()')) / 1000;
  etape = 'conduite, page ' + await js('document.visibilityState + " " + innerWidth + "x" + innerHeight');
  await js('document.getElementById("go").click()');
  await pause(1500);
  const touche = { key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87 };
  await cdp('Input.dispatchKeyEvent', { type: 'keyDown', ...touche });
  await pause(+(arg.chauffe || 10) * 1000); // le temps que le jeu ajuste sa propre qualité
  // --analyse : qui travaille ? fil du jeu, processus graphique, fonctions les plus coûteuses
  const nav = new WebSocket((await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl);
  await new Promise((r) => { nav.onopen = r; });
  const procs = () => new Promise((r) => { nav.onmessage = (m) => r(JSON.parse(m.data).result?.processInfo || []); nav.send('{"id":1,"method":"SystemInfo.getProcessInfo"}'); });
  const avant = await procs(), tA = Date.now();
  if ('analyse' in arg) { await cdp('Profiler.enable'); await cdp('Profiler.start'); }
  // --appels : durée de chaque fonction WebGL, et ce qui se passe pendant les images lentes
  if ('appels' in arg) await js(`(()=>{const P=WebGL2RenderingContext.prototype,S=window.__ap={},F=window.__lent=[];let im={};for(const k of Object.getOwnPropertyNames(P)){const d=Object.getOwnPropertyDescriptor(P,k);if(typeof d.value!=='function'||k==='constructor')continue;const f=d.value;S[k]=[0,0,0];P[k]=function(...a){const t=performance.now(),r=f.apply(this,a),x=performance.now()-t,s=S[k];s[0]++;s[1]+=x;if(x>s[2])s[2]=x;im[k]=(im[k]||0)+x;return r}}
    let p=0;const lt=[];new PerformanceObserver(l=>{}).observe({entryTypes:['longtask']});(function b(t){if(p&&t-p>30)F.push([Math.round(t-p),Object.entries(im).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,v])=>k+' '+v.toFixed(1)).join(', ')]);im={};p=t;requestAnimationFrame(b)})(0)})()`);
  const d = await js(`new Promise(r=>{const d=[];let p=0;const s=performance.now();(function f(t){if(p)d.push(t-p);p=t;performance.now()-s<${+(arg.duree || 12) * 1000}?requestAnimationFrame(f):r(d)})(performance.now())})`);
  const dt = (Date.now() - tA) / 1000, coeurs = {};
  for (const x of await procs()) { const a = avant.find((y) => y.id === x.id); if (a) coeurs[x.type] = +Math.max(coeurs[x.type] || 0, (x.cpuTime - a.cpuTime) / dt).toFixed(2); }
  nav.close();
  if ('analyse' in arg) {
    const { profile: q } = (await cdp('Profiler.stop')).result, c = new Map(), noms = new Map(q.nodes.map((n) => [n.id, n.callFrame.functionName || '(anonyme)']));
    let tot = 0; q.samples.forEach((x, i) => { const t = q.timeDeltas[i]; tot += t; c.set(noms.get(x), (c.get(noms.get(x)) || 0) + t); });
    console.log('fil du jeu, % du temps :', [...c].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([n, t]) => `${n} ${(t / tot * 100).toFixed(1)}`).join(' | '));
  }
  if ('appels' in arg) console.log(await js(`Object.entries(__ap).filter(x=>x[1][1]>3).sort((a,b)=>b[1][1]-a[1][1]).slice(0,16).map(([k,[n,t,m]])=>k+' n='+n+' total='+t.toFixed(0)+'ms max='+m.toFixed(1)).join('\\n')+'\\nimages lentes : '+__lent.length+'\\n'+__lent.slice(0,25).map(x=>x.join(' ms : ')).join('\\n')`));
  const infos = await js('({toile:document.getElementById("c").width+"x"+document.getElementById("c").height,fenetre:innerWidth+"x"+innerHeight,dpr:devicePixelRatio,visible:document.visibilityState,vitesse:document.getElementById("hud")?.innerText.replace(/\\s+/g," ").slice(0,90),chrome:navigator.userAgent.match(/Chrome\\/\\d+/)[0]})');
  if (arg.capture) { const c = await cdp('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(arg.capture, Buffer.from(c.result.data, 'base64')); }
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...touche });
  const v = d.filter((x) => x > 0), tri = [...v].sort((a, b) => a - b);
  const moy = v.reduce((a, b) => a + b, 0) / v.length;
  console.log(JSON.stringify({ qui, echelle: arg.echelle, angle: arg.angle, ips: Math.round(1000 / moy), bas1: Math.round(1000 / tri[Math.floor(tri.length * 0.99)]), pireMs: Math.round(tri.at(-1)), chargement: +chargement.toFixed(1), coeurs, ...infos }));
} catch (e) { console.log(JSON.stringify({ qui, ...arg, erreur: String(e.message || e) })); process.exitCode = 1; }
finally {
  ws?.close();
  await tuer();
}
