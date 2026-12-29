// S'exécute avant le code de chaque page (et de chaque cadre, car beaucoup de jeux sont dans une iframe).
const { contextBridge, ipcRenderer } = require('electron');

const EN = !navigator.language.startsWith('fr');
const PALIERS = [1, 0.85, 0.75, 0.67, 0.5];
let config = ipcRenderer.sendSync('config-jeu');

if (config) {
  let palier = 0;
  let echelle = config.echelle === 'auto' ? 1 : config.echelle;

  // Les moteurs web (three.js, Unity, Babylon...) calculent leur résolution avec devicePixelRatio.
  contextBridge.executeInMainWorld({
    func: (depart) => {
      const d = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio');
      if (!d?.get || !d.configurable) return;
      let e = depart;
      Object.defineProperty(window, 'devicePixelRatio', { ...d, get() { return d.get.call(window) * e; } });
      window.addEventListener('nj-echelle', (ev) => { e = ev.detail; window.dispatchEvent(new Event('resize')); });
    },
    args: [echelle],
  });
  const appliquer = (e) => {
    if (e === echelle) return;
    echelle = e;
    window.dispatchEvent(new CustomEvent('nj-echelle', { detail: e }));
  };

  // ---------- Échelle automatique ----------
  // Baisse d'un palier si le jeu reste sous la cible, et revient en arrière si cela n'a rien apporté
  // (dans ce cas c'est le processeur qui limite, pas la carte graphique).
  let bas = 0, essai = null, bloque = false, attente = 2;
  const remise = () => { bas = 0; essai = null; bloque = false; attente = 2; palier = 0; };
  function auto(ips) {
    if (config.echelle !== 'auto' || bloque) return;
    if (attente > 0) { attente--; return; }
    if (essai !== null) {
      const gagne = ips > essai * 1.07;
      essai = null;
      if (!gagne) { palier--; appliquer(PALIERS[palier]); bloque = true; return; }
    }
    bas = ips < config.hertz * 0.88 ? bas + 1 : 0;
    if (bas >= 2 && palier < PALIERS.length - 1) {
      essai = ips; bas = 0; attente = 1;
      palier++;
      appliquer(PALIERS[palier]);
    }
  }

  ipcRenderer.on('config', (_e, c) => {
    const change = c.echelle !== config.echelle || c.hertz !== config.hertz;
    config = c;
    if (change) { remise(); appliquer(c.echelle === 'auto' ? 1 : c.echelle); }
    dessiner();
  });

  // ---------- Mesure et compteur ----------
  let hud = null, toile = null, texte = '';
  const N = 1024, durees = new Float32Array(N);
  let n = 0, dernier = 0, debutHud = 0, imagesHud = 0, debutAuto = 0, imagesAuto = 0;

  const chercher = () => {
    toile = null;
    let max = innerWidth * innerHeight * 0.3;
    for (const c of document.querySelectorAll('canvas')) {
      const a = c.clientWidth * c.clientHeight;
      if (a > max) { max = a; toile = c; }
    }
  };
  function dessiner() {
    if (!config.hud || !toile) { hud?.remove(); hud = null; return; }
    if (!hud) {
      hud = document.createElement('div');
      hud.style.cssText = 'position:fixed;top:8px;right:8px;z-index:2147483647;pointer-events:none;padding:5px 9px;border-radius:6px;background:rgba(10,14,18,.78);color:#e8f0f2;font:600 13px/1.35 Consolas,monospace;white-space:pre;contain:content';
    }
    const parent = document.fullscreenElement && document.fullscreenElement.tagName !== 'CANVAS' ? document.fullscreenElement : document.documentElement;
    if (hud.parentNode !== parent) parent.append(hud);
    if (hud.textContent !== texte) hud.textContent = texte;
  }
  function boucle(t) {
    requestAnimationFrame(boucle);
    const d = t - dernier;
    dernier = t;
    if (d > 1000 || d <= 0) { debutHud = debutAuto = t; imagesHud = imagesAuto = 0; return; }
    durees[n++ % N] = d;
    imagesHud++; imagesAuto++;
    if (t - debutHud >= 1000) {
      const ips = imagesHud * 1000 / (t - debutHud);
      debutHud = t; imagesHud = 0;
      chercher();
      if (toile && config.hud) {
        const tri = durees.slice(0, Math.min(n, N)).sort();
        const pire = tri[Math.floor(tri.length * 0.99)];
        texte = EN
          ? `${Math.round(ips)} fps   1% low ${Math.round(1000 / pire)}\n${toile.width}×${toile.height}   scale ${Math.round(echelle * 100)}%`
          : `${Math.round(ips)} i/s   1 % bas ${Math.round(1000 / pire)}\n${toile.width}×${toile.height}   échelle ${Math.round(echelle * 100)} %`;
      }
      dessiner();
    }
    if (t - debutAuto >= 3000) {
      const ips = imagesAuto * 1000 / (t - debutAuto);
      debutAuto = t; imagesAuto = 0;
      if (toile) auto(ips);
    }
  }
  requestAnimationFrame(boucle);
}
