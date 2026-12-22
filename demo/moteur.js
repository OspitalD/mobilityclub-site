// Le téléphone tient la pose. Ce qui bouge : les blocs de l'app, qui sortent de l'écran, se retournent et se remettent en place.
import { THREE, rendu, lumieres, telephone, plan, extrude, rectArrondi, charger, mobile, reduit, smooth, easeOutBack, clamp01, APP_W, APP_H, STATUS_H, SW, SH, BODY_W, BODY_H, SCREEN_Z } from './kit3d.js';
import { AVEC_NOM, NOM_EFFACE } from './histoire.js';
const K = 2, PX = SW / APP_W, EP = 0.024, BI = 0.003;
const images = new Map();
const LI = (i) => i.videoWidth || i.width;
export const image = (e) => { if (!images.has(e)) { const p = charger(`/demo/img/${e}.webp`); p.catch(() => images.delete(e)); images.set(e, p); } return images.get(e); };
const films = new Map();
export const film = (n) => { if (!films.has(n)) { const v = document.createElement('video'); v.muted = v.playsInline = true; v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.preload = 'auto'; const u = `/demo/img/${n}.mp4`; v.pret = fetch(u).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => new Promise((ok, non) => { v.onerror = non; v.onloadeddata = ok; v.src = URL.createObjectURL(b); v.load(); })).catch(() => { v.src = u; v.load(); }).finally(() => { v.onerror = v.onloadeddata = null; }); films.set(n, v); } return films.get(n); };
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }

// L'app écrit « Salut + prénom » : on remplace le prénom de la capture par celui du visiteur, même place, même police.
function entete(c, img, e, nom, im = 0) {
  const efface = NOM_EFFACE.includes(e);
  if (!efface && !AVEC_NOM.includes(e)) return;
  c.save(); c.translate(0, STATUS_H);
  if (e === 'voix-4-ajustee') { const p = new Path2D(); p.rect(0, 0, APP_W, 90); p.roundRect(110, 10, 171, 45.5, 22.7); c.clip(p, 'evenodd'); }
  const k = LI(img) / APP_W, x = e === 'voix-4-ajustee' ? 6 : 204;
  c.drawImage(img, x * k, 33 * k, 2 * k, 40 * k, 14, 33, 190, 40);
  if (!efface) {
    // Film du lancement : l'en-tête s'assombrit (image 13 et suivantes), puis le décor monte par-dessus (image 17).
    if (im === 17) { c.beginPath(); c.rect(0, 0, APP_W, 48); c.clip(); }
    c.globalAlpha = im < 13 ? 1 : im === 13 ? 0.89 : im < 17 ? 0.78 : 0.65;
    c.fillStyle = '#F5F5F3'; c.font = '700 28px "Plus Jakarta Sans", sans-serif'; c.letterSpacing = '-1.1px'; c.textBaseline = 'alphabetic';
    let t = nom ? `Salut ${nom}` : 'Salut'; while (c.measureText(t).width > 236 && t.length > 6) t = t.slice(0, -2).trimEnd() + '…';
    c.fillText(t, 18, 59);
  }
  c.restore();
}
function composer(img, e, nom, cv, im) {
  const s = mobile() ? 1.7 : K; if (!cv) { cv = document.createElement('canvas'); cv.width = Math.round(APP_W * s); cv.height = Math.round(APP_H * s); }
  const c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.scale(cv.width / APP_W, cv.height / APP_H);
  c.fillStyle = '#0D0F0E'; c.fillRect(0, 0, APP_W, APP_H);
  // La barre d'état prolonge le haut de la capture : pas de marche de couleur sous l'heure.
  c.drawImage(img, 0, 0, LI(img), 2, 0, 0, APP_W, STATUS_H + 1);
  c.drawImage(img, 0, STATUS_H, APP_W, APP_H - STATUS_H);
  entete(c, img, e, nom, im);
  c.fillStyle = c.strokeStyle = '#F5F5F3'; c.font = '600 16px -apple-system, "Helvetica Neue", sans-serif'; c.textBaseline = 'alphabetic'; c.letterSpacing = '0px'; c.textAlign = 'center'; c.fillText('9:41', 64, 32); c.textAlign = 'left';
  for (let i = 0; i < 4; i++) { rr(c, 290 + i * 5.2, 30 - (i + 1) * 2.7, 3.4, (i + 1) * 2.7, 0.8); c.fill(); }
  c.globalAlpha = 0.4; c.lineWidth = 1.6; rr(c, 334, 20.5, 24, 12, 3.5); c.stroke(); c.globalAlpha = 1; rr(c, 336, 22.5, 18, 8, 2); c.fill();
  c.fillStyle = 'rgba(245,245,243,.85)'; rr(c, APP_W / 2 - 67, APP_H - 9, 134, 5, 2.5); c.fill();
  return cv;
}
const texture = (cv, r) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = r.capabilities.getMaxAnisotropy(); return t; };

const FRAG = `
uniform sampler2D tA, tB; uniform float uP, uMode, uDim; varying vec2 vUv;
void main() {
  float y = 1.0 - vUv.y, bord = 1.0 - uP;
  vec4 a = texture2D(tA, vUv), b = texture2D(tB, vUv);
  vec4 aP = texture2D(tA, vec2(vUv.x + 0.3 * uP, vUv.y)), bP = texture2D(tB, vec2(vUv.x - bord, vUv.y));
  vec3 fondu = mix(a.rgb, b.rgb, uP);
  vec3 pousse = vUv.x >= bord ? bP.rgb : aP.rgb * (1.0 - 0.5 * uP);
  float l = uP * 1.04 - 0.02;
  vec3 balai = (y < l ? b.rgb : a.rgb) + vec3(0.045, 0.62, 0.35) * (1.0 - smoothstep(0.0, 0.006, abs(y - l))) * step(0.001, uP) * step(uP, 0.999);
  vec3 voile = uP < 0.45 ? a.rgb * (1.0 - uP / 0.45) : b.rgb * smoothstep(0.45, 1.0, uP);
  vec3 c = uMode < 0.5 ? fondu : (uMode < 1.5 ? pousse : (uMode < 2.5 ? balai : voile));
  gl_FragColor = vec4(c * uDim, 1.0);
  #include <colorspace_fragment>
}`;
const MODE = { fondu: 0, net: 0, glisse: 1, pousse: 1, balaie: 2, voile: 3 }, DUREE = { fondu: 0.34, net: 0.001, glisse: 0.5, pousse: 0.5, balaie: 1.5, voile: 0.42 };

// Le retour dans l'écran : encore un tour, puis la plaque reprend sa place exacte. Un bloc retourné (ancien → nouveau) rentre droit.
function rentrer(b, d) { b.ph = 3; b.t = 0; b.d = d; b.l0 = Math.max(0, b.l); b.z0 = b.zz ?? b.z; b.rd = b.rot; b.dr = b.face ? -b.rot : b.rot ? -b.rot : Math.PI * 2; }

export class Moteur {
  constructor(canvas, place, suivi) {
    this.canvas = canvas; this.place = place; this.suivi = suivi; this.nom = '';
    this.r = rendu(canvas); this.scene = new THREE.Scene(); lumieres(this.r, this.scene);
    this.cam = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
    const { ph, m1, m2 } = telephone(); this.ph = ph; m1.visible = m2.visible = false; ph.children.at(-1).material.opacity = 0.06; this.scene.add(ph);
    this.u = { tA: { value: null }, tB: { value: null }, uP: { value: 0 }, uMode: { value: 0 }, uDim: { value: 1 } };
    const m = new THREE.Mesh(plan(SW, SH, 0.082), new THREE.ShaderMaterial({ uniforms: this.u, fragmentShader: FRAG, toneMapped: false, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }' }));
    m.position.z = SCREEN_Z; ph.add(m);
    this.cache = new Map(); this.blocs = []; this.tr = null; this.haut = 0; this.e = null;
    this.entree = reduit ? 1 : 0; this.t = 0; this.lent = 0; this.n = 0;
    this.taille(); new ResizeObserver(() => this.taille()).observe(place); addEventListener('resize', () => this.taille());
    let av = performance.now();
    const boucle = (now) => { requestAnimationFrame(boucle); const brut = (now - av) / 1000; av = now; if (document.hidden || this.pause) return; this.regime(brut); this.image(Math.min(0.04, brut)); };
    requestAnimationFrame(boucle);
  }
  // Appareil lent : on baisse la finesse du rendu plutôt que la fluidité.
  regime(d) { if (d > 0.07) return; // une pause isolée n'est pas un appareil lent
    this.lent = this.lent * 0.95 + d * 0.05; if (++this.n > 90 && this.lent > 0.022 && this.r.getPixelRatio() > 1) { this.r.setPixelRatio(Math.max(1, this.r.getPixelRatio() * 0.8)); this.taille(); this.n = 0; } }
  taille() {
    const s = this.canvas.parentElement.getBoundingClientRect(), p = this.place.getBoundingClientRect();
    this.w = s.width; this.h = s.height; if (!this.w || !p.height) return;
    this.r.setSize(this.w, this.h, false); this.cam.aspect = this.w / this.h; this.cam.updateProjectionMatrix();
    const haut = Math.min(p.height * 0.93, (p.width * 0.86 * BODY_H) / BODY_W), tan = Math.tan(THREE.MathUtils.degToRad(13));
    this.dist = (BODY_H * this.h) / (haut * 2 * tan); this.cx = (p.left - s.left + p.width / 2) / this.w; this.cy = (p.top - s.top + p.height / 2) / this.h;
  }
  async tex(e) {
    const cle = AVEC_NOM.includes(e) ? `${e}|${this.nom}` : e;
    if (!this.cache.has(cle)) { const img = await image(e); if (!this.cache.has(cle)) { const t = texture(composer(img, e, this.nom), this.r); this.r.initTexture(t); this.cache.set(cle, t); } }
    const t = this.cache.get(cle); this.cache.delete(cle); this.cache.set(cle, t);
    for (const [k, v] of this.cache) { if (this.cache.size <= (mobile() ? 5 : 9)) break; if (v !== this.u.tA.value && v !== this.u.tB.value && v !== t) { v.dispose(); this.cache.delete(k); } }
    return t;
  }
  // Un bloc encore dehors se retourne et rentre avant qu'on change d'écran.
  poser() { if (reduit || !this.blocs.some((b) => b.ph < 4)) return Promise.resolve(); for (const b of this.blocs) if (b.ph < 3) rentrer(b, 0.36); return new Promise((ok) => setTimeout(ok, 380)); }
  retirer() { for (const b of this.blocs) { this.ph.remove(b.g, b.creux); b.jette.forEach((d) => d.dispose()); } this.blocs = []; }
  // blocs : sortent, font un tour, se remettent. face : se retournent de l'ancien contenu vers le nouveau. partent : quittent l'écran pour de bon.
  async montrer(e, tr = 'fondu', { couleur = '#3ECFA0', blocs = [], face = [], partent = [], avant } = {}, vivant = () => true) {
    const [t] = await Promise.all([this.tex(e), this.poser()]); if (!vivant()) return false;
    const img = await image(e), vieux = (avant || this.e) && (face.length || partent.length) ? await image(avant || this.e) : null; if (!vivant()) return false;
    this.retirer(); this.finir(); this.e = e;
    if (vieux) { face.forEach((b, i) => this.bloc(img, b, couleur, 0.05 + i * 0.1, vieux)); partent.forEach((b, i) => this.bloc(vieux, b, couleur, 0.05 + i * 0.13, null, true)); }
    if (!this.u.tA.value || reduit) { this.u.tA.value = this.u.tB.value = t; this.u.uP.value = 0; }
    else { this.u.tB.value = t; this.u.uMode.value = MODE[tr]; this.tr = { p: 0, d: DUREE[tr] }; await new Promise((ok) => { this.tr.ok = ok; }); if (!vivant()) return false; }
    const r = partent.length ? 0.45 : face.length ? 0.3 : 0.1; blocs.forEach((b, i) => this.bloc(img, b, couleur, r + i * 0.1));
    return true;
  }
  // Écran animé : un film de la vraie app, redessiné dans l'écran du téléphone. S'il ne part pas (réseau, économie d'énergie), on passe à la suite.
  async film(nom, e, vivant) {
    const v = film(nom); await Promise.race([v.pret, new Promise((r) => setTimeout(r, 4000))]); if (!vivant()) return; try { v.currentTime = 0; } catch {}
    const img = await image(e); if (!vivant()) return; const cv = composer(img, e, this.nom), t = texture(cv, this.r); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
    let garde, ok; const fini = new Promise((r) => { ok = r; }), arme = (ms) => { clearTimeout(garde); garde = setTimeout(ok, ms); }; let vu = -1, pose = false;
    this.film_ = () => { if (!vivant()) { ok(); return; } if (v.readyState >= 2 && v.currentTime !== vu) { vu = v.currentTime; arme(1500); const im = Math.floor(vu * 30 + 0.01); composer(v, im < 18 ? e : nom, this.nom, cv, im); t.needsUpdate = true; if (!pose) { pose = true; this.finir(); this.u.tA.value = this.u.tB.value = t; } } };
    arme(3000); v.onended = v.onerror = ok; v.play().catch(ok); await fini; clearTimeout(garde); this.film_ = null; v.onended = v.onerror = null; v.pause(); this.vieux?.dispose(); this.vieux = t;
  }
  finir() { if (!this.tr) return; const { ok } = this.tr; this.tr = null; this.u.tA.value = this.u.tB.value; this.u.uP.value = 0; ok?.(); }
  dosBloc(w, h, couleur) { // l'envers d'une plaque : la matière du club, à la couleur de la question
    const cv = document.createElement('canvas'); cv.width = w * 2; cv.height = h * 2; const c = cv.getContext('2d'), g = c.createLinearGradient(0, 0, cv.width, cv.height), k = new THREE.Color(couleur), m = (f) => `#${k.clone().multiplyScalar(f).getHexString()}`;
    g.addColorStop(0, m(0.55)); g.addColorStop(1, m(0.12)); c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height);
    c.fillStyle = couleur; c.font = `italic 800 ${Math.min(48, h)}px "Plus Jakarta Sans", sans-serif`; c.letterSpacing = '-1.5px'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Mobility Club', cv.width / 2, cv.height / 2); return cv;
  }
  bloc(img, [x, y, w, h, r], couleur, retard, vieux, part) {
    if (reduit) return;
    const coupe = (im) => { const cv = document.createElement('canvas'), k = LI(im) / APP_W; cv.width = w * 2; cv.height = h * 2; cv.getContext('2d').drawImage(im, x * k, y * k, w * k, h * k, 0, 0, cv.width, cv.height); return texture(cv, this.r); };
    const map = coupe(img), map2 = vieux ? coupe(vieux) : texture(this.dosBloc(w, h, couleur), this.r), W = w * PX, H = h * PX, g = new THREE.Group(), ep = EP * Math.min(1, 0.35 + h / 110), force = couleur === '#E8A020' ? 0.42 : 0.9, face = ep / 2 + BI + 0.0004;
    const c = new THREE.Vector3((x + w / 2) * PX - SW / 2, SH / 2 - (STATUS_H + y + h / 2) * PX, SCREEN_Z + 0.0004 - face);
    const cote = new THREE.MeshStandardMaterial({ color: 0x161c1a, metalness: 0.6, roughness: 0.3, emissive: couleur, emissiveIntensity: 0, transparent: !!part }), dessus = new THREE.MeshStandardMaterial({ color: 0x121614, roughness: 0.5, transparent: !!part });
    const cg = extrude(rectArrondi(W - BI * 2, H - BI * 2, (r - 1) * PX), ep, BI, 3), fg = plan(W, H, r * PX), fm = new THREE.MeshBasicMaterial({ map, toneMapped: false, transparent: !!part }), fd = new THREE.MeshBasicMaterial({ map: map2, toneMapped: false, transparent: !!part });
    const f = new THREE.Mesh(fg, fm), d = new THREE.Mesh(fg, fd); f.position.z = face; d.position.z = -face; d.rotation.x = Math.PI; f.renderOrder = d.renderOrder = 4; g.add(new THREE.Mesh(cg, [dessus, cote]), f, d); g.position.copy(c); if (vieux) g.rotation.x = Math.PI;
    const nm = new THREE.MeshBasicMaterial({ color: 0x040505, transparent: true, opacity: 0, depthWrite: false }), creux = new THREE.Mesh(fg, nm); creux.position.set(c.x, c.y, SCREEN_Z + 0.0002); creux.renderOrder = 1; if (part) creux.visible = false;
    this.ph.add(creux, g); this.blocs.push({ g, creux, c, cote, nm, part, mats: [fm, fd, cote, dessus], ph: 0, t: 0, l: 0, force, rot: vieux ? Math.PI : 0, r0: vieux ? Math.PI : Math.PI * 2, face: !!vieux, retard, H, tient: vieux ? 0.25 : 1.5, z: Math.max(0.13, H / 2 + 0.035), jette: [map, map2, cg, fg, fm, fd, cote, dessus, nm] });
  }
  bouger(b, dt) {
    b.t += dt;
    if (b.ph === 0) { if (b.t < b.retard) return; b.ph = 1; b.t = 0; b.rot = b.face ? Math.PI : 0; }
    if (b.part) { const q = Math.min(1, b.t / 0.95), m = smooth(q); b.l = Math.min(1, q * 3); b.g.position.set(b.c.x + 0.16 * m * m, b.c.y + 0.5 * m * m, b.c.z + b.z * easeOutBack(Math.min(1, q * 2.4)) + 0.25 * m); b.g.rotation.set(-Math.PI * 1.6 * m, 0.5 * m, 0.25 * m); for (const k of b.mats) k.opacity = 1 - smooth((q - 0.45) / 0.5); b.cote.emissiveIntensity = b.force * b.l; if (q >= 1) { b.ph = 4; b.l = 0; b.g.visible = false; } return; }
    if (b.ph === 1) { const q = Math.min(1, b.t / 1.05); b.l = easeOutBack(Math.min(1, q * 2)); b.rot = b.r0 * (1 - smooth((q - 0.14) / 0.74)); b.zz = b.z + (0.085 - b.z) * smooth((q - 0.72) / 0.28); if (q >= 1) { b.ph = 2; b.t = 0; b.rot = 0; } }
    else if (b.ph === 2) { if (b.t > b.tient) rentrer(b, 0.8); }
    else if (b.ph === 3) { const q = Math.min(1, b.t / b.d), h = b.l0 * (1 - smooth((q - 0.45) / 0.55)); b.rot = b.rd + b.dr * smooth(q / 0.82); b.l = h; if (b.dr) b.zz = b.z0 + (b.z - b.z0) * Math.sin(Math.PI * Math.min(1, q / 0.82)); if (q >= 1) { b.ph = 4; b.l = 0; b.rot = 0; b.g.visible = false; } }
    const l = Math.max(0, b.l), p = 1 - Math.abs(Math.cos(b.rot)) ** 0.5;
    b.g.position.set(b.c.x, b.c.y, b.c.z + (b.zz ?? b.z) * l); b.g.rotation.set(-b.rot - 0.05 * l * (1 - p), 0.04 * l, 0); b.g.scale.setScalar(1 + 0.05 * Math.min(1, l));
    b.cote.emissiveIntensity = b.force * Math.min(1, l); b.nm.opacity = 0.92 * clamp01(l * 5);
  }
  toucher() {}
  image(dt) {
    if (!this.dist) return; this.t += dt; const u = this.u; this.film_?.();
    if (this.tr) { const T = this.tr; T.p = Math.min(1, T.p + dt / T.d); u.uP.value = smooth(T.p); if (T.p >= 1) this.finir(); }
    let haut = 0; this.haut = 0; for (const b of this.blocs) if (b.ph < 4) { this.bouger(b, dt); haut = Math.max(haut, Math.min(1, b.l)); if (b.ph === 2 || b.ph === 3) this.haut = Math.max(this.haut, 0.085 * Math.max(0, b.l)); }
    u.uDim.value = 1 - 0.34 * haut;
    this.entree = Math.min(1, this.entree + dt / 1.1); const e = 1 - Math.pow(1 - this.entree, 3);
    this.ph.rotation.set(0.05 + 0.4 * (1 - e), (mobile() ? -0.13 : -0.2) - 0.9 * (1 - e), 0); this.ph.position.set(0, -0.7 * (1 - e), 0);
    this.cam.position.set(0, 0, this.dist); this.cam.lookAt(0, 0, 0); this.cam.setViewOffset(this.w, this.h, (0.5 - this.cx) * this.w, (0.5 - this.cy) * this.h, this.w, this.h);
    this.r.render(this.scene, this.cam); this.suivi((r) => this.zone(r));
  }
  zone({ x, y, w, h }, z = 0) {
    const v = new THREE.Vector3(); let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
    for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) { v.set(px * PX - SW / 2, SH / 2 - (STATUS_H + py) * PX, SCREEN_Z + z).applyMatrix4(this.ph.matrixWorld).project(this.cam); const X = ((v.x + 1) / 2) * this.w, Y = ((1 - v.y) / 2) * this.h; a = Math.min(a, X); b = Math.min(b, Y); c = Math.max(c, X); d = Math.max(d, Y); }
    return { x: a, y: b, w: c - a, h: d - b };
  }
}
