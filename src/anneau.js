// Mur d'écrans courbé : un écran par jeu, celui du milieu est choisi et donne sa couleur à la page.
// Rien ne tourne en boucle : l'image ne change que quand on agit, la carte graphique reste au jeu.
class Anneau {
  constructor(zone, { choisir = () => {}, lancer = () => {}, nommer = (j) => j.nom }) {
    Object.assign(this, { zone, choisir, lancer, nommer, jeux: [], cartes: [], i: 0 });
    let dernier = 0;
    zone.parentElement.addEventListener('wheel', (e) => {
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (this.molette === false || Math.abs(d) < 4 || e.timeStamp - dernier < 170) return;
      dernier = e.timeStamp; this.pas(Math.sign(d));
    }, { passive: true });
  }

  // jeux : [{ url, nom, icone, affiche, teinte }] ; sans teinte, elle est tirée de l'image
  afficher(jeux, i = 0) {
    this.jeux = jeux;
    this.cartes = jeux.map((j, n) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'jeu'; b.title = this.nommer(j); b.setAttribute('aria-label', this.nommer(j));
      b.onclick = () => (n === this.i ? this.lancer(j, b) : this.aller(n));
      this.habiller(b, j);
      return b;
    });
    this.zone.replaceChildren(...this.cartes);
    this.aller(Math.max(0, Math.min(i, jeux.length - 1)));
  }

  habiller(b, j) {
    const face = document.createElement('span');
    face.className = 'face';
    let h = 0;
    for (const c of j.url) h = (h * 31 + c.charCodeAt(0)) % 360;
    h = j.teinte ?? h;
    j.lum = h;
    face.style.setProperty('--h', h);
    const lettre = () => Object.assign(document.createElement('i'), { textContent: (j.nom || '?')[0].toLocaleUpperCase() });
    const image = (src, classe, sinon) => {
      const i = Object.assign(new Image(), { className: classe, alt: '', draggable: false });
      i.onload = () => { const l = j.teinte ?? Anneau.teinte(i); if (l !== null) { j.lum = l; face.style.setProperty('--h', l); if (this.jeux[this.i] === j) this.eclairer(j); } };
      i.onerror = () => i.replaceWith(sinon());
      i.src = src;
      return i;
    };
    const secours = () => (j.icone ? image(j.icone, 'icone', lettre) : lettre());
    face.append(j.affiche ? image(j.affiche, 'affiche', secours) : secours());
    b.replaceChildren(face);
  }

  changerAffiche(url, affiche) {
    const n = this.jeux.findIndex((j) => j.url === url);
    if (n >= 0) { this.jeux[n].affiche = affiche; this.habiller(this.cartes[n], this.jeux[n]); }
  }

  pas(d) {
    const n = this.jeux.length;
    if (n) this.aller(n >= 6 ? (this.i + d + n) % n : Math.max(0, Math.min(n - 1, this.i + d)));
  }

  aller(i) {
    this.i = i;
    const n = this.jeux.length;
    this.cartes.forEach((b, x) => {
      let k = x - i;
      if (n >= 6) k = ((k + n + (n >> 1)) % n) - (n >> 1); // assez d'écrans pour faire le tour
      b.style.setProperty('--k', Math.max(-3, Math.min(3, k)));
      b.classList.toggle('loin', Math.abs(k) > 2);
      b.tabIndex = k ? -1 : 0;
      if (k) b.removeAttribute('aria-current'); else b.setAttribute('aria-current', 'true');
    });
    if (this.jeux[i]) { this.eclairer(this.jeux[i]); this.choisir(this.jeux[i], i); }
  }

  eclairer(j) {
    const s = document.documentElement.style;
    s.setProperty('--lum', `oklch(.82 .14 ${j.lum})`);
    s.setProperty('--halo', `oklch(.47 .16 ${j.lum})`);
  }

  // Teinte vive la plus présente d'une image (null si elle est grise ou illisible).
  static teinte(img) {
    const l = 40, h = 24, c = Object.assign(document.createElement('canvas'), { width: l, height: h }), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, l, h);
    let d;
    try { d = g.getImageData(0, 0, l, h).data; } catch { return null; }
    const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), cases = new Float64Array(24);
    for (let p = 0; p < d.length; p += 4) {
      if (d[p + 3] < 200) continue;
      const r = lin(d[p]), v = lin(d[p + 1]), b = lin(d[p + 2]);
      const L = Math.cbrt(0.4122 * r + 0.5363 * v + 0.0815 * b), M = Math.cbrt(0.2119 * r + 0.6807 * v + 0.1074 * b), S = Math.cbrt(0.0883 * r + 0.2817 * v + 0.63 * b);
      const A = 1.978 * L - 2.4286 * M + 0.4506 * S, B = 0.0259 * L + 0.7828 * M - 0.8087 * S, C = Math.hypot(A, B);
      if (C > 0.035) cases[Math.floor(((Math.atan2(B, A) * 180 / Math.PI + 360) % 360) / 15)] += C ** 1.6;
    }
    const note = (i) => cases[i] + 0.6 * (cases[(i + 1) % 24] + cases[(i + 23) % 24]);
    let m = 0;
    for (let i = 1; i < 24; i++) if (note(i) > note(m)) m = i;
    return note(m) > 0.05 ? m * 15 + 7 : null;
  }
}
