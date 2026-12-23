// /jeu — kit 3D partagé des 3 directions (refonte du 15/12). Chaque direction a son module dir-X.js :
//   a « Vitrine »  : la cartouche Habitude en plastique laqué, étiquette or, devant Le jeu et Salle ;
//   b « Téléphone » : le téléphone de l'app (vraies captures V2) qui voyage de section en section ;
//   c « Console »  : la console du jeu, la cartouche Habitude qui s'enfiche, l'écran qui s'allume.
// Rien d'important n'attend la 3D : texte, prix et boutons sont dans le HTML. Sans WebGL, la page reste entière.
import * as THREE from './vendor/three.module.min.js';
export { THREE };
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

export const reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const mobile = () => matchMedia('(max-width: 759px)').matches;
export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const smooth = (v) => { const x = clamp01(v); return x * x * (3 - 2 * x); };
export const easeOutBack = (v) => { const x = clamp01(v), c = 1.45; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

// ---------- Rendu ----------
export function rendu(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: !mobile(), alpha: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(devicePixelRatio || 1, mobile() ? 2.5 : 2));
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.setClearColor(0x000000, 0);
  return r;
}
export function lumieres(r, scene, { rim = 0x3ecfa0, rim2 = 0xb990e0, or = 0 } = {}) {
  const pm = new THREE.PMREMGenerator(r);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  pm.dispose();
  const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(2.2, 3, 4);
  const a = new THREE.PointLight(rim, 10, 8, 1.6); a.position.set(-1.8, 1.2, -1.1);
  const b = new THREE.PointLight(rim2, 5, 7, 1.6); b.position.set(1.9, -1.3, -0.8);
  scene.add(key, a, b);
  if (or) { const c = new THREE.PointLight(or, 7, 6, 1.6); c.position.set(1.6, 1.4, 1.2); scene.add(c); }
}

// ---------- Géométrie ----------
export function rectArrondi(w, h, r, coupe = 0) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  if (coupe) { s.lineTo(x + w, y + h - coupe); s.lineTo(x + w - coupe, y + h); }
  else { s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); }
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
export function extrude(shape, depth, bevel, segs = 4) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.9, bevelSegments: segs, curveSegments: 14 });
  g.translate(0, 0, -depth / 2); g.computeVertexNormals();
  return g;
}
export function plan(w, h, r) {
  const g = new THREE.ShapeGeometry(rectArrondi(w, h, r), 12);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return g;
}
export function tex(cv, pixel = false) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  if (pixel) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; }
  t.anisotropy = 8;
  return t;
}
export const charger = (u) => new Promise((ok, ko) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = ko; i.src = u; });

// ---------- Étiquettes de cartouche en pixel art (mêmes icônes 8×8 que les sprites de la page) ----------
export const TEINTES = { 'jeu-base': ['#1D5C49', '#3ECFA0', '#A8F2D6'], habitude: ['#84612F', '#E8A020', '#FFE08A'], salle: ['#2E3233', '#5E6364', '#8A8F90'] };
export const ICONES = {
  'jeu-base': ['..XXXX..', '.X....X.', 'X..XX..X', 'X.XXXX.X', 'X.XXXX.X', 'X..XX..X', '.X....X.', '..XXXX..'],
  habitude: ['........', '.......X', '......XX', 'X....XX.', 'XX..XX..', '.XXXX...', '..XX....', '........'],
  salle: ['........', 'XX....XX', 'XX....XX', 'XXXXXXXX', 'XXXXXXXX', 'XX....XX', 'XX....XX', '........'],
};
export const NOMS = { 'jeu-base': 'LE JEU', habitude: 'HABITUDE', salle: 'SALLE' };
export function etiquette(k) {
  const t = TEINTES[k], u = 16, cv = document.createElement('canvas');
  cv.width = 20 * u; cv.height = 16 * u;
  const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
  const px = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x * u, y * u, w * u, h * u); };
  px(0, 0, 20, 16, t[0]); px(0, 0, 19, 15, t[2]); px(1, 1, 18, 14, t[1]);
  px(1, 1, 4, 1, t[2]); px(1, 2, 1, 2, t[2]);
  const ic = ICONES[k];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (ic[y][x] === 'X') px(6 + x, 2 + y, 1, 1, t[0]);
  g.fillStyle = t[0]; g.font = `600 ${u * 2.1}px "Pixelify Sans", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(NOMS[k], cv.width / 2, 12.6 * u);
  return tex(cv, true);
}

// ---------- Cartouche ----------
export const CW = 1.0, CH = 1.18, CD = 0.2;
export function cartouche(k, { eteinte = false } = {}) {
  const grp = new THREE.Group();
  const plast = new THREE.MeshPhysicalMaterial({ color: eteinte ? 0x1a1d1e : 0x24282a, roughness: 0.34, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.5, sheenColor: 0xd8dcda });
  const corps = new THREE.Mesh(extrude(rectArrondi(CW, CH, 0.06, 0.16), CD, 0.025), plast);
  grp.add(corps);
  // étiquette en relief léger, brillante
  const lab = new THREE.MeshPhysicalMaterial({ map: etiquette(k), roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08, emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0 });
  const e = new THREE.Mesh(plan(0.78, 0.62, 0.03), lab);
  e.position.set(-0.02, 0.17, CD / 2 + 0.027); grp.add(e);
  // creux de l'étiquette
  const creux = new THREE.Mesh(plan(0.82, 0.66, 0.04), new THREE.MeshStandardMaterial({ color: 0x1b1e1f, roughness: 0.8 }));
  creux.position.set(-0.02, 0.17, CD / 2 + 0.0255); grp.add(creux);
  // rainures du bas + flèche d'insertion
  const rain = new THREE.MeshStandardMaterial({ color: 0x24282a, roughness: 0.6 });
  for (let i = 0; i < 9; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.13, 0.02), rain);
    b.position.set(-0.36 + i * 0.09, -0.43, CD / 2 + 0.02); grp.add(b);
  }
  const fl = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.05, 3), new THREE.MeshStandardMaterial({ color: 0x8a8f90, roughness: 0.5 }));
  fl.rotation.z = Math.PI; fl.position.set(0, -0.24, CD / 2 + 0.03); grp.add(fl);
  if (eteinte) {
    // cadenas en volume
    const or = new THREE.MeshPhysicalMaterial({ color: 0xddbf75, metalness: 1, roughness: 0.25, clearcoat: 1 });
    const c = new THREE.Mesh(extrude(rectArrondi(0.2, 0.16, 0.025), 0.05, 0.01, 2), or);
    c.position.set(0.3, 0.02, CD / 2 + 0.06); grp.add(c);
    const anse = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 8, 20, Math.PI), or);
    anse.position.set(0.3, 0.1, CD / 2 + 0.06); grp.add(anse);
  }
  return grp;
}

// ---------- Téléphone (kit3d du catalogue scenes-motion-mc, porté en JS) ----------
export const APP_W = 390, APP_H = 844, STATUS_H = 47, K = 3;
export const SW = 0.7, SH = (SW * APP_H) / APP_W, BODY_W = SW + 0.046, BODY_H = SH + 0.052, BODY_D = 0.05, BEV = 0.013;
export const SCREEN_Z = BODY_D / 2 + BEV + 0.0006;
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
export function ecran(shot) {
  const s = mobile() ? 0.6 : 1, cv = document.createElement('canvas');
  cv.width = APP_W * K * s; cv.height = APP_H * K * s;
  const c = cv.getContext('2d');
  c.fillStyle = '#0D0F0E'; c.fillRect(0, 0, cv.width, cv.height);
  c.drawImage(shot, 0, STATUS_H * K * s, cv.width, (APP_H - STATUS_H) * K * s);
  c.scale(K * s, K * s);
  c.fillStyle = '#F5F5F3'; c.font = '600 16px -apple-system, "Helvetica Neue", sans-serif'; c.textAlign = 'center';
  c.fillText('9:41', 64, 32);
  for (let i = 0; i < 4; i++) { rr(c, 290 + i * 5.2, 30 - (i + 1) * 2.7, 3.4, (i + 1) * 2.7, 0.8); c.fill(); }
  c.globalAlpha = 0.4; c.strokeStyle = '#F5F5F3'; c.lineWidth = 1.6; rr(c, 334, 20.5, 24, 12, 3.5); c.stroke();
  c.globalAlpha = 1; rr(c, 336, 22.5, 18, 8, 2); c.fill();
  c.fillStyle = 'rgba(245,245,243,.85)'; rr(c, APP_W / 2 - 67, APP_H - 9, 134, 5, 2.5); c.fill();
  return tex(cv);
}
export function telephone() {
  const ph = new THREE.Group();
  const verreNoir = new THREE.MeshPhysicalMaterial({ color: 0x050606, metalness: 0.1, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.06 });
  const cadre = new THREE.MeshPhysicalMaterial({ color: 0x5b605e, metalness: 1, roughness: 0.17, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.6 });
  ph.add(new THREE.Mesh(extrude(rectArrondi(BODY_W, BODY_H, 0.1), BODY_D, BEV, 6), [verreNoir, cadre]));
  const ilot = new THREE.Mesh(plan(0.15, 0.042, 0.021), new THREE.MeshBasicMaterial({ color: 0 }));
  ilot.position.set(0, SH / 2 - 0.036, BODY_D / 2 + BEV + 0.0022); ph.add(ilot);
  const bouton = (x, y, h) => { const m = new THREE.Mesh(extrude(rectArrondi(0.012, h, 0.005), 0.02, 0.002, 2), cadre); m.position.set(x, y, 0); ph.add(m); };
  bouton(-BODY_W / 2 - 0.006, 0.42, 0.07); bouton(-BODY_W / 2 - 0.006, 0.3, 0.12); bouton(-BODY_W / 2 - 0.006, 0.16, 0.12); bouton(BODY_W / 2 + 0.006, 0.28, 0.19);
  const geo = plan(SW, SH, 0.082);
  const m1 = new THREE.MeshBasicMaterial({ toneMapped: false });
  const m2 = new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0, depthWrite: false });
  const e1 = new THREE.Mesh(geo, m1), e2 = new THREE.Mesh(geo, m2);
  e1.position.z = SCREEN_Z; e2.position.z = SCREEN_Z + 0.0004; e2.renderOrder = 1;
  const verre = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: 0, roughness: 0.04, transparent: true, opacity: 0.16, clearcoat: 1, depthWrite: false }));
  verre.position.z = SCREEN_Z + 0.0016; verre.renderOrder = 2;
  ph.add(e1, e2, verre);
  return { ph, m1, m2 };
}

// ---------- Console ----------
export function console3d(shot) {
  const grp = new THREE.Group();
  const W = 1.5, H = 2.36, D = 0.26;
  const coque = new THREE.MeshPhysicalMaterial({ color: 0x1b5f4b, roughness: 0.4, clearcoat: 0.9, clearcoatRoughness: 0.18, sheen: 0.5, sheenColor: 0xa8f2d6 });
  grp.add(new THREE.Mesh(extrude(rectArrondi(W, H, 0.16), D, 0.05, 5), coque));
  const front = D / 2 + 0.05;
  // biseau d'écran noir laqué
  const biseau = new THREE.Mesh(extrude(rectArrondi(1.22, 1.06, 0.08), 0.02, 0.008, 2), new THREE.MeshPhysicalMaterial({ color: 0x0b0d0c, roughness: 0.2, clearcoat: 1 }));
  biseau.position.set(0, 0.48, front + 0.004); grp.add(biseau);
  // écran : la vraie capture de l'app, recadrée sur la séance du jour
  const cv = document.createElement('canvas'); cv.width = 720; cv.height = 600;
  const c = cv.getContext('2d'); c.fillStyle = '#0D0F0E'; c.fillRect(0, 0, 720, 600);
  const sx = 0, sy = 150 * 3, sw = 390 * 3, sh = sw * (600 / 720);
  c.drawImage(shot, sx, sy, sw, sh, 0, 0, 720, 600);
  const t = tex(cv);
  const ecr = new THREE.MeshBasicMaterial({ map: t, toneMapped: false, transparent: true, opacity: 0 });
  const ecranM = new THREE.Mesh(plan(1.08, 0.9, 0.03), ecr);
  ecranM.position.set(0, 0.48, front + 0.027); grp.add(ecranM);
  const lueur = new THREE.MeshBasicMaterial({ color: 0x3ecfa0, transparent: true, opacity: 0, toneMapped: false });
  const lueurM = new THREE.Mesh(plan(1.08, 0.9, 0.03), lueur); lueurM.position.set(0, 0.48, front + 0.028); grp.add(lueurM);
  const vitre = new THREE.Mesh(plan(1.08, 0.9, 0.03), new THREE.MeshPhysicalMaterial({ color: 0, roughness: 0.03, transparent: true, opacity: 0.12, clearcoat: 1, depthWrite: false }));
  vitre.position.set(0, 0.48, front + 0.03); grp.add(vitre);
  // voyant
  const voyant = new THREE.MeshBasicMaterial({ color: 0x2a2e2f, toneMapped: false });
  const v = new THREE.Mesh(new THREE.CircleGeometry(0.022, 16), voyant); v.position.set(-0.54, 0.1, front + 0.003); grp.add(v);
  // croix directionnelle
  const noir = new THREE.MeshPhysicalMaterial({ color: 0x141716, roughness: 0.35, clearcoat: 0.8 });
  const croixS = new THREE.Shape(); const a = 0.06, b = 0.18;
  croixS.moveTo(-a, b); croixS.lineTo(a, b); croixS.lineTo(a, a); croixS.lineTo(b, a); croixS.lineTo(b, -a); croixS.lineTo(a, -a); croixS.lineTo(a, -b); croixS.lineTo(-a, -b); croixS.lineTo(-a, -a); croixS.lineTo(-b, -a); croixS.lineTo(-b, a); croixS.lineTo(-a, a); croixS.closePath();
  const croix = new THREE.Mesh(extrude(croixS, 0.04, 0.012, 2), noir); croix.position.set(-0.4, -0.5, front + 0.02); grp.add(croix);
  // boutons A / B : or et violet, laqués
  const btn = (col, x, y) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.06, 32), new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 })); m.rotation.x = Math.PI / 2; m.position.set(x, y, front + 0.025); grp.add(m); };
  btn(0xe8a020, 0.46, -0.4); btn(0xb990e0, 0.46, -0.64);
  // deux touches plates, horizontales, sous l'écran
  for (const x of [-0.1, 0.1]) { const m = new THREE.Mesh(extrude(rectArrondi(0.14, 0.04, 0.02), 0.02, 0.008, 2), noir); m.position.set(x, -0.2, front + 0.01); grp.add(m); }
  // haut-parleur : grille de points en bas, centrée
  const trou = new THREE.CircleGeometry(0.018, 10);
  for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) { const m = new THREE.Mesh(trou, noir); m.position.set(-0.18 + i * 0.06, -1.02 + j * 0.06, front + 0.002); grp.add(m); }
  // fente à cartouche
  const fente = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.06, 0.22), new THREE.MeshStandardMaterial({ color: 0x050606 }));
  fente.position.set(0, H / 2 + 0.03, 0); grp.add(fente);
  return { grp, ecr, lueur, voyant, H };
}

// ---------- Boucle commune ----------
export function boucle(canvas, scene, camera, r, frame) {
  let vis = true, raf = 0, w = 0, h = 0;
  const taille = () => {
    const b = canvas.getBoundingClientRect();
    if (b.width === w && b.height === h) return;
    w = b.width; h = b.height; r.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
  };
  const t0 = performance.now();
  const tick = (now) => { raf = 0; taille(); frame((now - t0) / 1000, w, h); r.render(scene, camera); if (vis && !reduit) raf = requestAnimationFrame(tick); };
  const relance = () => { if (!raf) raf = requestAnimationFrame(tick); };
  new IntersectionObserver((e) => { vis = e[0].isIntersecting; if (vis) relance(); }, { rootMargin: '120px' }).observe(canvas);
  addEventListener('resize', relance); addEventListener('scroll', () => { if (reduit) relance(); }, { passive: true });
  relance();
  return relance;
}
export const souris = { x: 0, y: 0 };
addEventListener('pointermove', (e) => { souris.x = e.clientX / innerWidth - 0.5; souris.y = e.clientY / innerHeight - 0.5; }, { passive: true });
export const progresHeros = (el) => { const b = el.getBoundingClientRect(); return clamp01(-b.top / Math.max(1, b.height)); };

