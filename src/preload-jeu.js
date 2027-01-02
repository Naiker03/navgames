// S'exécute avant le code de chaque page (et de chaque cadre, car beaucoup de jeux sont dans une iframe).
const { contextBridge, ipcRenderer } = require('electron');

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
  // ---------- Rythme stable ----------
  // Comme sur console : si le jeu ne suit pas l'écran, il est appelé à intervalle régulier (un rafraîchissement sur 2, sur 3...)
  // au lieu d'alterner images courtes et longues. Installé seulement si le réglage est actif au chargement de la page.
  let cadence = 1, mesures = null;
  if (config.stable) {
    window.addEventListener('nj-rythme', (e) => { mesures = String(e.detail).split('|').map(Number); cadence = mesures[2] || 1; });
    contextBridge.executeInMainWorld({ args: [config.hertz], func: (depart) => {
      const natif = window.requestAnimationFrame.bind(window), dire = window.dispatchEvent.bind(window);
      let hertz = depart, actif = true, pret = false, k = 1, essai = false, mauvais = 0, attente = 20000, change = 0, debut = 0;
      let file = new Map(), enCours = null, id = 0, prevu = false, dernier = 0, travail = 0, vus = [], seconde = 0;
      window.requestAnimationFrame = function requestAnimationFrame(f) {
        if (typeof f !== 'function') return natif(f); // même erreur que d'habitude
        file.set(++id, f);
        if (!prevu) { prevu = true; natif(tour); }
        return id;
      };
      window.cancelAnimationFrame = function cancelAnimationFrame(n) { file.delete(Number(n)); enCours?.delete(Number(n)); };
      window.addEventListener('nj-pret', (e) => { pret = !!e.detail; });
      window.addEventListener('nj-stable', (e) => { hertz = Math.abs(e.detail); actif = e.detail > 0; if (!actif) k = 1; raz(); });
      function raz() { vus = []; travail = 0; debut = 0; mauvais = 0; }
      function tour(t) {
        const p = 1000 / hertz, d = t - dernier;
        if (k > 1 && d >= 0 && d < (k - 0.5) * p) { natif(tour); return; }
        prevu = false;
        dernier = t;
        const a = performance.now();
        enCours = file; file = new Map();
        for (const [n, f] of enCours) { enCours.delete(n); try { f(t); } catch (e) { reportError(e); } }
        enCours = null;
        if (d > 500 || d <= 0) { raz(); seconde = t; return; } // chargement, ou page restée cachée
        travail += performance.now() - a;
        vus.push(d);
        if (!debut) { debut = t; seconde = t; }
        if (t - seconde >= 1000) {
          const r = vus.slice(-Math.max(1, Math.round(hertz * 3 / k))).sort((x, y) => x - y), moy = r.reduce((x, y) => x + y, 0) / r.length;
          dire(new CustomEvent('nj-rythme', { detail: `${Math.round(1000 / moy)}|${Math.round(1000 / r[Math.floor(r.length * 0.99)])}|${k}` }));
          seconde = t;
        }
        if (t - debut >= 3000) { if (actif) juger(t, p); vus = []; travail = 0; debut = t; }
      }
      function juger(t, p) {
        const rates = vus.filter((x) => x > (k + 0.5) * p).length / vus.length, max = Math.max(1, Math.floor(hertz / 30));
        if (rates > 0.05) {
          mauvais++;
          if (k < max && (essai || (pret && mauvais >= 2))) {
            const tri = vus.sort((x, y) => x - y);
            k = essai ? k + 1 : Math.min(max, Math.max(k + 1, Math.round(tri[Math.floor(tri.length * 0.9)] / p)));
            if (essai) attente = Math.min(240000, attente * 2); // remontée trop tôt : le prochain essai attendra plus
            essai = false; mauvais = 0; change = t;
          }
          return;
        }
        mauvais = 0;
        if (essai) { essai = false; change = t; return; }
        if (k > 1 && t - change > attente && travail / vus.length < 0.8 * (k - 1) * p) { k--; essai = true; change = t; }
      }
    } });
  }
  const signaler = (nom, v) => window.dispatchEvent(new CustomEvent(nom, { detail: v }));

  const appliquer = (e) => {
    if (e === echelle) return;
    echelle = e;
    window.dispatchEvent(new CustomEvent('nj-echelle', { detail: e }));
  };

  // ---------- Échelle automatique ----------
  // La cible est 60 images par seconde, ou la fréquence de l'écran si elle est plus basse : au-dessus, le jeu ne rame pas et garde sa netteté.
  // Baisse d'un palier si le jeu reste sous la cible, et revient en arrière si cela n'a rien apporté
  // (dans ce cas c'est le processeur qui limite, pas la carte graphique) ; nouvel essai plus tard, la scène ayant pu changer.
  // Remonte d'un palier quand le jeu tient la cible depuis un moment. Chaque essai raté double l'attente du suivant.
  let bas = 0, essai = null, bloque = 0, attente = 2, repos = 20, haut = 0, montee = 10, remonte = false;
  const remise = () => { bas = haut = bloque = palier = 0; essai = null; remonte = false; attente = 2; repos = 20; montee = 10; };
  function auto(ips) {
    const cible = Math.min(60, config.hertz), rame = ips < cible * 0.88;
    const limite = config.stable ? 2 : PALIERS.length - 1; // en rythme stable, ralentir vaut mieux qu'une image floue
    if (config.stable) signaler('nj-pret', config.echelle !== 'auto' || bloque > 0 || palier >= limite || !rame);
    if (config.echelle !== 'auto' || cadence > 1) return;
    if (bloque > 0) { bloque--; return; }
    if (attente > 0) { attente--; return; }
    if (remonte) {
      remonte = false;
      if (rame) { palier++; appliquer(PALIERS[palier]); montee = Math.min(160, montee * 2); attente = 1; return; }
    }
    if (essai !== null) {
      const gagne = ips > essai * 1.07;
      essai = null;
      if (!gagne) { palier--; appliquer(PALIERS[palier]); bloque = repos; repos = Math.min(320, repos * 2); return; }
    }
    bas = rame ? bas + 1 : 0;
    haut = palier > 0 && ips >= Math.min(config.hertz * 0.97, cible * 1.25) ? haut + 1 : 0;
    if (haut >= montee) { haut = 0; attente = 1; remonte = true; palier--; appliquer(PALIERS[palier]); return; }
    if (bas >= 2 && palier < limite) {
      essai = ips; bas = 0; attente = 1;
      palier++;
      appliquer(PALIERS[palier]);
    }
  }

  ipcRenderer.on('config', (_e, c) => {
    const change = c.echelle !== config.echelle || c.hertz !== config.hertz;
    if (c.stable !== config.stable || c.hertz !== config.hertz) signaler('nj-stable', c.stable ? c.hertz : -c.hertz); // sans effet si la page a été chargée sans ce réglage
    config = c;
    if (change) { remise(); appliquer(c.echelle === 'auto' ? 1 : c.echelle); }
    dessiner();
  });

  // ---------- Messages et manette ----------
  let avis = null, finAvis = 0;
  ipcRenderer.on('message', (_e, t) => {
    if (window === top ? document.fullscreenElement?.tagName === 'IFRAME' : !document.fullscreenElement) return; // un seul cadre l'affiche
    if (!avis) {
      avis = document.createElement('div');
      avis.popover = 'manual'; // visible même au-dessus d'un jeu en plein écran
      avis.setAttribute('role', 'status');
      avis.style.cssText = 'position:fixed;inset:auto auto 8vh 50%;transform:translateX(-50%);margin:0;border:0;pointer-events:none;padding:12px 20px;border-radius:6px;background:rgba(10,14,18,.9);color:#f5f6fa;font:600 17px/1.4 "Segoe UI",sans-serif;max-width:80vw;text-align:center';
    }
    avis.textContent = t;
    document.documentElement.append(avis);
    avis.showPopover();
    clearTimeout(finAvis);
    finAvis = setTimeout(() => avis.remove(), 2500);
  });

  // Select + Start maintenus : retour à l'accueil. Lu seulement si une manette a servi à l'accueil.
  let lu = 0, tenu = 0;
  function manette(t) {
    if (!config.manette || t - lu < 150) return;
    lu = t;
    let oui = false;
    try { oui = navigator.getGamepads().some((m) => m?.buttons[8]?.pressed && m.buttons[9]?.pressed); } catch { /* cadre sans accès à la manette */ }
    if (!oui) tenu = 0;
    else if (!tenu) tenu = t;
    else if (t - tenu > 1200) { tenu = Infinity; ipcRenderer.send('accueil-manette'); }
  }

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
    manette(t);
    const d = t - dernier;
    dernier = t;
    if (d > 1000 || d <= 0) { debutHud = debutAuto = t; imagesHud = imagesAuto = 0; return; }
    durees[n++ % N] = d;
    imagesHud++; imagesAuto++;
    if (t - debutHud >= 1000) {
      let ips = imagesHud * 1000 / (t - debutHud);
      debutHud = t; imagesHud = 0;
      chercher();
      if (toile && config.hud) {
        const tri = durees.slice(0, Math.min(n, N)).sort();
        let pire = tri[Math.floor(tri.length * 0.99)];
        if (mesures) { ips = mesures[0]; pire = 1000 / mesures[1]; } // images du jeu, pas celles de l'écran
        const [ligne1, ligne2] = config.mots;
        texte = `${ligne1.replace('{0}', Math.round(ips)).replace('{1}', Math.round(1000 / pire))}\n${toile.width}×${toile.height}   ${ligne2.replace('{0}', Math.round(echelle * 100))}`;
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
