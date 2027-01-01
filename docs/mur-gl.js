// Dessine le mur d'écrans avec la carte graphique (WebGL). Les boutons de la page restent dessous, invisibles, pour les clics et le clavier.
// En CSS, ces grands écrans en perspective coûtaient plus de 20 ms par image en 3440 px ; ici, moins d'une.
// Rien n'est redessiné quand rien ne bouge.
class MurGL {
  static creer(zone) { try { const m = new MurGL(zone); return m.gl ? m : null; } catch (e) { console.error(e); return null; } }

  constructor(zone) {
    const c = this.toile = Object.assign(document.createElement('canvas'), { className: 'mur-gl' });
    c.setAttribute('aria-hidden', 'true');
    this.gl = c.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false });
    if (!this.gl) return;
    Object.assign(this, { zone, cartes: [], pos: 0, cible: 0, v: 0, pli: 1, lance: 0, sens: 0, image: 0, avant: 0 });
    this.preparer();
    c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.perdu = true; if (!this.libre) setTimeout(() => this.reprendre()); });
    c.addEventListener('webglcontextrestored', () => { this.perdu = false; this.preparer(); for (const k of this.cartes) { k.tex = null; if (k.dessin) this.envoyer(k); } this.reveiller(); });
    zone.classList.add('gl'); zone.before(c);
    new ResizeObserver(() => this.dessiner()).observe(c);
    new ResizeObserver(() => this.dessiner()).observe(zone);
  }

  preparer() {
    const g = this.gl, p = g.createProgram(), ajoute = (type, src) => {
      const s = g.createShader(type);
      g.shaderSource(s, '#version 300 es\nprecision highp float;' + src); g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(g.getShaderInfoLog(s));
      g.attachShader(p, s);
    };
    ajoute(g.VERTEX_SHADER, `
      in vec2 a; uniform vec2 ecran, taille, centre; uniform float R, P, angle, recul, marge, miroir, zoom, dy; out vec2 l;
      void main(){
        l = vec2((a.x-.5)*(taille.x+2.*marge), a.y*(taille.y+2.*marge)-marge);
        float f = angle+l.x/R, z = R-R*cos(f)-recul, w = (P-z)/P, y = miroir>0. ? 2.*taille.y+miroir-l.y : l.y;
        vec2 q = vec2(R*sin(f), y-.42*taille.y)/w, m = vec2(0., .08*taille.y);
        q = centre+m+(q-m)*zoom+vec2(0., dy);
        gl_Position = vec4((q/ecran*2.-1.)*vec2(1.,-1.)*w, 0., w);
      }`);
    ajoute(g.FRAGMENT_SHADER, `
      in vec2 l; out vec4 o; uniform vec2 taille; uniform vec3 lum; uniform float voile, choix, op, miroir, coin, lueur; uniform sampler2D t;
      void main(){
        vec2 q = abs(l-vec2(0.,taille.y*.5))-taille*.5+coin;
        float d = length(max(q,0.))+min(max(q.x,q.y),0.)-coin, aa = max(fwidth(d),1e-4), plein = clamp(.5-d/aa,0.,1.);
        vec3 c = mix(texture(t, vec2(l.x/taille.x+.5, l.y/taille.y)).rgb, vec3(.02,.024,.047), voile);
        c = mix(c, lum, choix*clamp(.5+(d+2.)/aa,0.,1.));
        float a = op*(miroir>0. ? .34*clamp(1.-(taille.y-l.y)/(.38*taille.y),0.,1.) : 1.), h = miroir>0. ? 0. : .6*choix*op/(1.+exp(1.7*max(d,0.)/lueur));
        h *= clamp((lueur*2.4-d)/lueur,0.,1.);
        o = vec4(c,1.)*plein*a+vec4(lum,1.)*h*(1.-plein);
      }`);
    g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p); g.useProgram(p);
    this.u = {};
    for (let i = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i--;) { const n = g.getActiveUniform(p, i).name; this.u[n] = g.getUniformLocation(p, n); }
    const N = 24, s = [];
    for (let i = 0; i <= N; i++) s.push(i / N, 0, i / N, 1);
    this.sommets = s.length / 2;
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array(s), g.STATIC_DRAW);
    g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    this.aniso = g.getExtension('EXT_texture_filter_anisotropic');
  }

  // oklch(L C h) en rouge, vert, bleu
  static couleur(L, C, h) {
    const a = C * Math.cos(h * Math.PI / 180), b = C * Math.sin(h * Math.PI / 180);
    const l = (L + 0.3963 * a + 0.2158 * b) ** 3, m = (L - 0.1056 * a - 0.0639 * b) ** 3, s = (L - 0.0895 * a - 1.2915 * b) ** 3;
    return [4.0767 * l - 3.3077 * m + 0.231 * s, -1.2684 * l + 2.6098 * m - 0.3413 * s, -0.0042 * l - 0.7034 * m + 1.7076 * s]
      .map((v) => { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; });
  }

  vider(n) {
    for (const k of this.cartes) if (k.tex) this.gl.deleteTexture(k.tex);
    this.cartes = Array.from({ length: n }, () => ({ survol: 0, vers: 0, lum: [1, 1, 1] }));
    this.neuf = true;
  }

  /** Compose l'image d'un écran : affiche entière, icône au milieu, ou initiale. Renvoie false si l'image est interdite de lecture. */
  peindre(n, h, img, affiche, lettre) {
    const k = this.cartes[n], c = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 }), g = c.getContext('2d');
    if (!k) return true;
    g.fillStyle = `oklch(.36 .11 ${h})`; g.fillRect(0, 0, 1280, 720);
    if (img && affiche) {
      const e = Math.max(1280 / img.naturalWidth, 720 / img.naturalHeight), l = img.naturalWidth * e, H = img.naturalHeight * e;
      g.drawImage(img, (1280 - l) / 2, (720 - H) / 2, l, H);
    } else {
      g.save(); g.beginPath(); g.roundRect(499, 219, 282, 282, 50); g.clip();
      if (img) {
        const e = 282 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1), l = (img.naturalWidth || 1) * e, H = (img.naturalHeight || 1) * e;
        g.drawImage(img, 640 - l / 2, 360 - H / 2, l, H);
      } else {
        g.fillStyle = `oklch(.78 .14 ${h})`; g.fillRect(499, 219, 282, 282);
        g.fillStyle = '#07080d'; g.font = '900 166px Archivo,"Segoe UI",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(lettre, 640, 370);
      }
      g.restore();
    }
    k.lum = MurGL.couleur(0.82, 0.14, h);
    try { g.getImageData(0, 0, 1, 1); } catch { return false; }
    k.dessin = c; this.envoyer(k); this.reveiller();
    return true;
  }

  envoyer(k) {
    const g = this.gl;
    if (this.perdu) return;
    k.tex ??= g.createTexture();
    g.bindTexture(g.TEXTURE_2D, k.tex);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, k.dessin);
    g.generateMipmap(g.TEXTURE_2D);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    if (this.aniso) g.texParameterf(g.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }

  get anime() { return document.documentElement.classList.contains('anime'); }
  survoler(n, oui) { if (this.cartes[n]) { this.cartes[n].vers = +oui; this.reveiller(); } }
  aller(i) {
    const n = this.cartes.length;
    let d = i - this.cible;
    if (n >= 6) d -= Math.round(d / n) * n; // par le chemin le plus court
    this.cible += d;
    if (this.neuf) { this.neuf = false; this.pos = this.cible = i; this.v = 0; }
    this.reveiller();
  }
  // Pendant une partie, le mur rend sa mémoire à la carte graphique ; il est recréé au retour à l'accueil.
  liberer() { this.libre = true; this.perte ??= this.gl.getExtension('WEBGL_lose_context'); if (!this.perdu) this.perte?.loseContext(); }
  reprendre() { this.libre = false; if (this.perdu) this.perte?.restoreContext(); }
  replier() { this.pli = 0; this.plie = true; this.dessiner(); }
  deplier() { this.plie = false; this.reveiller(); }
  ouvrir() { this.sens = 1; this.reveiller(); }
  fermer() { this.sens = 0; this.lance = 0; this.reveiller(); }

  reveiller() { if (!this.image) { this.avant = 0; this.image = requestAnimationFrame((t) => this.tour(t)); } }

  tour(t) {
    const dt = this.avant ? Math.min(0.05, (t - this.avant) / 1000) : 1 / 120, anime = this.anime;
    this.avant = t;
    let bouge = false;
    // Ressort amorti : la vitesse reste continue, même en appuyant plusieurs fois de suite.
    const w = 12, x = this.pos - this.cible, e = Math.exp(-w * dt), q = this.v + w * x;
    if (!anime || (Math.abs(x) < 4e-4 && Math.abs(this.v) < 4e-3)) { this.pos = this.cible; this.v = 0; } else { this.pos = this.cible + (x + q * dt) * e; this.v = (this.v - w * q * dt) * e; bouge = true; }
    const vers = (v, but, pas) => { if (v === but) return v; if (!anime) return but; bouge = true; return v < but ? Math.min(but, v + pas) : Math.max(but, v - pas); };
    if (!this.plie) this.pli = vers(this.pli, 1, dt / 0.8);
    this.lance = vers(this.lance, this.sens, dt / 0.42);
    for (const k of this.cartes) k.survol = vers(k.survol, k.vers, dt / 0.2);
    this.dessiner();
    this.image = bouge ? requestAnimationFrame((s) => this.tour(s)) : 0;
  }

  dessiner() {
    const g = this.gl, u = this.u, c = this.toile, r = devicePixelRatio, L = c.clientWidth, H = c.clientHeight;
    if (this.perdu || !L || !H) return;
    const l = Math.round(L * r), h = Math.round(H * r);
    if (c.width !== l || c.height !== h) { c.width = l; c.height = h; }
    g.viewport(0, 0, l, h); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
    const z = this.zone.getBoundingClientRect(), k0 = c.getBoundingClientRect(), W = z.height / 0.5625, HT = z.height, n = this.cartes.length;
    const milieu = z.top - k0.top + HT / 2, pli = 1 - (1 - this.pli) ** 3, la = this.lance ** 2.4, zoom = 1 + (Math.max(L / W, H / HT) * 1.06 - 1) * la;
    g.uniform2f(u.ecran, L, H); g.uniform2f(u.taille, W, HT); g.uniform2f(u.centre, z.left - k0.left + z.width / 2, z.top - k0.top + 0.42 * HT);
    g.uniform1f(u.R, W * 1.55); g.uniform1f(u.P, W * 4); g.uniform1f(u.recul, (1 - pli) * W * 0.93); g.uniform1f(u.coin, 6); g.uniform1f(u.lueur, W * 0.11);
    const liste = this.cartes.map((k, x) => { let d = x - this.pos; if (n >= 6) d -= Math.round(d / n) * n; return [k, d]; })
      .filter(([k, d]) => k.tex && Math.abs(d) < 2.6).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    for (const [k, d] of liste) {
      const m = Math.abs(d), choix = Math.max(0, 1 - m), central = m < 0.5, op = pli * Math.min(1, Math.max(0, (2.6 - m) / 0.5)) * (central ? 1 : 1 - Math.min(1, this.lance * 2.5));
      if (op <= 0) continue;
      g.bindTexture(g.TEXTURE_2D, k.tex);
      g.uniform1f(u.angle, d * pli * 38 * Math.PI / 180); g.uniform3fv(u.lum, k.lum); g.uniform1f(u.choix, choix * (1 - la)); g.uniform1f(u.op, op);
      g.uniform1f(u.voile, Math.min(1, m) * (0.52 - 0.32 * k.survol));
      g.uniform1f(u.zoom, central ? zoom : 1); g.uniform1f(u.dy, central ? (H / 2 - milieu) * la : 0);
      if (this.lance === 0) { g.uniform1f(u.miroir, 10); g.uniform1f(u.marge, 1); g.drawArrays(g.TRIANGLE_STRIP, 0, this.sommets); }
      g.uniform1f(u.miroir, 0); g.uniform1f(u.marge, choix > 0 ? W * 0.27 : 1); g.drawArrays(g.TRIANGLE_STRIP, 0, this.sommets);
    }
  }
}
