import { THREE, reduit, mobile, clamp01, smooth, easeOutBack, rectArrondi, extrude, plan, tex, boucle, souris, progresHeros } from './kit3d.js';

// ---------- a : la vitrine ----------
// Une idée : la pièce de collection. La cartouche Habitude lévite au-dessus d'un socle laqué noir, sous un
// projecteur ; le socle la reflète (broches or comprises) et porte un liseré de lumière or. Derrière, dans la
// pénombre, Le jeu (vert) et Salle (verrouillée, seul le cadenas or accroche la lumière).
// Le même rendu sert trois photos que dir-a.css pose plus bas dans la page (deux façons de jouer, dernier appel) :
// la vitrine se prolonge sans second canvas. Aucun texte ici : tout est dans le HTML.

// ----- Étiquettes pixel (mêmes icônes 8×8 et mêmes teintes que les sprites de la page) -----
const TEINTES = {
  'jeu-base': ['#1D5C49', '#3ECFA0', '#A8F2D6'], habitude: ['#84612F', '#E8A020', '#FFE08A'],
  salle: ['#7A2A22', '#E05A4A', '#FFB0A6'], nutri: ['#7A3A12', '#E8742A', '#FFC08A'],
  endu: ['#4B2F66', '#B990E0', '#E6D2F7'], skills: ['#1D5C49', '#3ECFA0', '#A8F2D6'],
};
const GRIS = ['#25292A', '#4C5152', '#6E7374'];
const ICONES = {
  'jeu-base': ['..XXXX..', '.X....X.', 'X..XX..X', 'X.XXXX.X', 'X.XXXX.X', 'X..XX..X', '.X....X.', '..XXXX..'],
  habitude: ['........', '.......X', '......XX', 'X....XX.', 'XX..XX..', '.XXXX...', '..XX....', '........'],
  salle: ['........', 'XX....XX', 'XX....XX', 'XXXXXXXX', 'XXXXXXXX', 'XX....XX', 'XX....XX', '........'],
  nutri: ['....X...', '...X....', '.XX.XX..', 'XXXXXXX.', 'XXXXXXX.', 'XXXXXXX.', '.XXXXX..', '..X.X...'],
  endu: ['........', '.XX..XX.', 'XXXXXXXX', 'XXXXXXXX', '.XXXXXX.', '..XXXX..', '...XX...', '........'],
  skills: ['...XX...', '...XX...', 'XXXXXXXX', '.XXXXXX.', '..XXXX..', '.XXXXXX.', '.XX..XX.', 'X......X'],
};
const NOMS = { 'jeu-base': 'LE JEU', habitude: 'HABITUDE', salle: 'SALLE' }; // les mêmes que le kit, rien de plus
function etiquette(k, eteinte) {
  const t = eteinte ? GRIS : TEINTES[k], u = 20, cv = document.createElement('canvas');
  cv.width = 20 * u; cv.height = 16 * u;
  const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
  const px = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x * u, y * u, w * u, h * u); };
  px(0, 0, 20, 16, t[0]); px(0, 0, 19, 15, t[2]); px(1, 1, 18, 14, t[1]);
  px(1, 1, 4, 1, t[2]); px(1, 2, 1, 2, t[2]);
  const ic = ICONES[k], nom = NOMS[k], oy = nom ? 2 : 4;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (ic[y][x] === 'X') px(6 + x, oy + y, 1, 1, t[0]);
  if (nom) { g.fillStyle = t[0]; g.font = `600 ${u * 2.1}px "Pixelify Sans", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(nom, cv.width / 2, 12.6 * u); }
  return tex(cv, true);
}

// ----- Rendu (copie du kit, avec le tampon de pochoir pour le reflet du socle) -----
function rendu(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.12;
  r.setClearColor(0x000000, 0);
  return r;
}
// Studio : une boîte noire et quelques boîtes à lumière. Ce sont elles qui dessinent les reflets longs du vernis.
function studio(r) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.BoxGeometry(30, 30, 30), new THREE.MeshBasicMaterial({ color: 0x040505, side: THREE.BackSide })));
  const boite = (w, h, col, k, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  boite(7, 3.2, 0xfff0d2, 7, 0, 9, 3);       // la douche du projecteur, chaude
  boite(1.1, 10, 0xffffff, 6, -9, 1.5, 4);   // bande froide à gauche : le fil de lumière sur l'arête
  boite(1.4, 9, 0xffc861, 7, 9, 0.5, -1);    // bande or à droite
  boite(9, 1.2, 0x3ecfa0, 2.2, -5, -1, -10); // rappel vert, derrière
  boite(5, 2.5, 0xfff6e6, 1.6, 2, 2, 11);    // face douce : l'étiquette ne meurt pas
  // le reflet de la façade : un grand panneau dont le bord coupe la face laquée en diagonale ; il glisse quand la pièce tourne
  const pan = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff3dc).multiplyScalar(1.5), side: THREE.DoubleSide }));
  pan.position.set(-8.0, 1.9, 5.9); pan.lookAt(0, 0, 0); pan.rotateZ(0.6); s.add(pan);
  const pm = new THREE.PMREMGenerator(r), t = pm.fromScene(s, 0.015).texture;
  pm.dispose();
  return t;
}
function eclairer(parent, { or = 1 } = {}) {
  const spot = new THREE.SpotLight(0xffe2b0, 105, 16, 0.36, 0.85, 1.7); spot.position.set(0.5, 5.6, 2.6); spot.target.position.set(0, -0.4, 0);
  const rimOr = new THREE.PointLight(0xe8a020, 26 * or, 9, 1.6); rimOr.position.set(2.1, 0.7, -1.3);
  const rimVert = new THREE.PointLight(0x3ecfa0, 14, 8, 1.6); rimVert.position.set(-2.3, 0.5, -1.6);
  const face = new THREE.DirectionalLight(0xfff4e2, 0.3); face.position.set(-1.6, 1.2, 5);
  parent.add(spot, spot.target, rimOr, rimVert, face);
}

// ----- La cartouche : deux demi-coques (le joint se voit), fenêtre d'étiquette creusée, fentes, broches or -----
const CW = 1.0, CH = 1.18;
function trou(cx, cy, w, h, r) {
  const p = new THREE.Path(), x = cx - w / 2, y = cy - h / 2;
  p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.quadraticCurveTo(x + w, y, x + w, y + r);
  p.lineTo(x + w, y + h - r); p.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  p.lineTo(x + r, y + h); p.quadraticCurveTo(x, y + h, x, y + h - r);
  p.lineTo(x, y + r); p.quadraticCurveTo(x, y, x + r, y);
  return p;
}
const GEO = {}; // géométries partagées entre toutes les cartouches
function geos() {
  if (GEO.dos) return GEO;
  GEO.dos = extrude(rectArrondi(CW, CH, 0.07, 0.17), 0.12, 0.02, 5);
  const f = rectArrondi(CW, CH, 0.07, 0.17);
  f.holes.push(trou(-0.02, 0.17, 0.8, 0.64, 0.04));
  for (let i = 0; i < 9; i++) f.holes.push(trou(-0.34 + i * 0.085, -0.41, 0.046, 0.15, 0.0225));
  GEO.face = extrude(f, 0.03, 0.012, 3);
  GEO.etiq = plan(0.83, 0.67, 0.03);
  const tri = new THREE.Shape(); tri.moveTo(-0.045, 0.028); tri.lineTo(0.045, 0.028); tri.lineTo(0, -0.03); tri.closePath();
  GEO.fleche = extrude(tri, 0.006, 0.003, 1);
  GEO.langue = new THREE.BoxGeometry(0.8, 0.075, 0.06);
  GEO.broche = new THREE.BoxGeometry(0.034, 0.052, 0.006);
  GEO.cadenas = extrude(rectArrondi(0.2, 0.16, 0.025), 0.05, 0.01, 2);
  GEO.anse = new THREE.TorusGeometry(0.06, 0.017, 10, 24, Math.PI);
  return GEO;
}
const Z_FOND = 0.04, Z_FACE = 0.061, Z_AVANT = Z_FACE + 0.027; // fond de la fenêtre (face avant du dos), centre et plan avant de la façade
function cartouche(k, { eteinte = false, reflet = false, fond = false } = {}) {
  const G = geos(), grp = new THREE.Group();
  const laque = new THREE.MeshPhysicalMaterial({ color: eteinte ? 0x0f1112 : 0x17191b, roughness: eteinte ? 0.5 : 0.3, clearcoat: eteinte ? 0.55 : 1, clearcoatRoughness: 0.05, envMapIntensity: eteinte ? 0.55 : 1.15 });
  const satin = new THREE.MeshPhysicalMaterial({ color: eteinte ? 0x121415 : 0x1d2022, roughness: eteinte ? 0.6 : 0.38, clearcoat: eteinte ? 0.4 : 1, clearcoatRoughness: 0.12, envMapIntensity: eteinte ? 0.5 : 1.1 });
  const dos = new THREE.Mesh(G.dos, laque); dos.position.z = -0.04; grp.add(dos);
  const face = new THREE.Mesh(G.face, satin); face.position.z = Z_FACE; face.scale.set(1.0135, 1.012, 1); grp.add(face);
  const map = etiquette(k, eteinte);
  const lab = new THREE.MeshPhysicalMaterial({ map, roughness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.12, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: eteinte ? 0.02 : fond ? 0.1 : 0.28, envMapIntensity: 0.32 });
  const e = new THREE.Mesh(G.etiq, lab); e.position.set(-0.02, 0.17, Z_FOND + 0.004); grp.add(e);
  const fl = new THREE.Mesh(G.fleche, new THREE.MeshPhysicalMaterial({ color: eteinte ? 0x2a2e2f : 0x5d6263, roughness: 0.4, clearcoat: 0.6 }));
  fl.position.set(0, -0.245, Z_AVANT + 0.004); grp.add(fl);
  // connecteur : une languette noire et ses broches dorées
  const langue = new THREE.Mesh(G.langue, new THREE.MeshStandardMaterial({ color: 0x090a0a, roughness: 0.7 }));
  langue.position.set(0, -CH / 2 - 0.04, -0.03); grp.add(langue);
  const orM = new THREE.MeshPhysicalMaterial({ color: eteinte ? 0x8d7a48 : 0xf0c65e, metalness: 1, roughness: 0.26, envMapIntensity: eteinte ? 0.7 : 1.6 });
  for (let i = 0; i < 13; i++) { const b = new THREE.Mesh(G.broche, orM); b.position.set(-0.342 + i * 0.057, -CH / 2 - 0.043, 0.002); grp.add(b); }
  if (eteinte) { // cadenas en volume : la seule chose qui brille sur une cartouche verrouillée
    const cad = new THREE.MeshPhysicalMaterial({ color: 0xe6c273, metalness: 1, roughness: 0.22, clearcoat: 1, envMapIntensity: 1.8 });
    const c = new THREE.Mesh(G.cadenas, cad); c.position.set(0.28, -0.02, Z_AVANT + 0.032); grp.add(c);
    const anse = new THREE.Mesh(G.anse, cad); anse.position.set(0.28, 0.06, Z_AVANT + 0.032); grp.add(anse);
  }
  if (reflet) { // reflet qui balaie l'étiquette une fois, à l'arrivée
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 4;
    const g = cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 256, 0);
    gr.addColorStop(0.36, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,248,225,.75)'); gr.addColorStop(0.64, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 4);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.center.set(0.5, 0.5); t.rotation = -0.5;
    const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    const s = new THREE.Mesh(G.etiq, m); s.position.copy(e.position); s.position.z += 0.003; s.userData.pasDeMiroir = true; grp.add(s);
    grp.userData.reflet = { m, t };
  }
  return grp;
}

// ----- Le socle : disque laqué noir, liseré or, flaque de lumière, ombre de contact -----
const Y0 = -1.0, RS = 1.04;
function degrade(taille, peindre) { const cv = document.createElement('canvas'); cv.width = cv.height = taille; peindre(cv.getContext('2d'), taille); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; }
function socle() {
  const grp = new THREE.Group();
  const flanc = new THREE.Mesh(new THREE.CylinderGeometry(RS, RS * 0.985, 0.13, 96, 1, true), new THREE.MeshPhysicalMaterial({ color: 0x0b0c0c, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.2 }));
  flanc.position.y = Y0 - 0.065; grp.add(flanc);
  // dessus : un voile sombre posé sur le reflet, la flaque chaude du projecteur
  const dessus = new THREE.Mesh(new THREE.CircleGeometry(RS, 96), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false, map: degrade(512, (g, n) => {
    g.fillStyle = 'rgba(9,10,10,.70)'; g.fillRect(0, 0, n, n);
    const a = g.createRadialGradient(n * 0.5, n * 0.56, 0, n * 0.5, n * 0.56, n * 0.5);
    a.addColorStop(0, 'rgba(255,210,135,.40)'); a.addColorStop(0.45, 'rgba(232,160,32,.13)'); a.addColorStop(1, 'rgba(232,160,32,0)');
    g.fillStyle = a; g.fillRect(0, 0, n, n);
    const b = g.createRadialGradient(n * 0.5, n * 0.5, n * 0.36, n * 0.5, n * 0.5, n * 0.5);
    b.addColorStop(0, 'rgba(0,0,0,0)'); b.addColorStop(1, 'rgba(0,0,0,.55)');
    g.fillStyle = b; g.fillRect(0, 0, n, n);
  }) }));
  dessus.rotation.x = -Math.PI / 2; dessus.position.y = Y0; dessus.renderOrder = 1; grp.add(dessus);
  const ombre = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false, map: degrade(128, (g, n) => {
    const a = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    a.addColorStop(0, 'rgba(0,0,0,.82)'); a.addColorStop(0.55, 'rgba(0,0,0,.34)'); a.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = a; g.fillRect(0, 0, n, n);
  }) }));
  ombre.rotation.x = -Math.PI / 2; ombre.position.y = Y0 + 0.002; ombre.renderOrder = 2; grp.add(ombre);
  // liseré or : plus vif face au spectateur, il s'éteint derrière
  const fil = degrade(256, (g, n) => {
    const a = g.createLinearGradient(0, 0, n, 0);
    a.addColorStop(0, '#3A2A14'); a.addColorStop(0.5, '#3A2A14'); a.addColorStop(0.62, '#DDBF75'); a.addColorStop(0.76, '#FFF1BD'); a.addColorStop(0.9, '#DDBF75'); a.addColorStop(1, '#3A2A14');
    g.fillStyle = a; g.fillRect(0, 0, n, n);
  });
  const lisere = new THREE.Mesh(new THREE.TorusGeometry(RS, 0.0075, 8, 160), new THREE.MeshBasicMaterial({ map: fil, toneMapped: false, fog: false }));
  lisere.rotation.x = Math.PI / 2; lisere.position.y = Y0; grp.add(lisere);
  return { grp, ombre, dessus };
}

// ----- Poussières dans le faisceau : quelques pixels d'or, lents. Ils donnent de l'air à la lumière. -----
function poussieres() {
  const N = 9, lots = [0, 1].map((j) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const m = new THREE.PointsMaterial({ color: j ? 0xffe08a : 0xfff1bd, size: j ? 3 : 2, sizeAttenuation: false, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.userData.pasDeMiroir = true; return pts;
  });
  const alea = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }; // toujours les mêmes : la pose fixe (mouvement réduit) est choisie
  const grains = Array.from({ length: N * 2 }, (_, i) => ({ a: alea(i) * 6.283, r: 0.25 + alea(i + 40) * 0.75, y: alea(i + 80), v: 0.018 + alea(i + 120) * 0.03, ph: alea(i + 160) * 6.283 }));
  const maj = (t, vis) => lots.forEach((pts, j) => {
    const p = pts.geometry.attributes.position;
    for (let i = 0; i < N; i++) {
      const g = grains[j * N + i], y = (g.y + t * g.v) % 1, a = g.a + Math.sin(t * 0.25 + g.ph) * 0.35, ray = g.r * (0.55 + 0.45 * (1 - y)); // le cône s'ouvre vers le socle
      p.setXYZ(i, Math.cos(a) * ray, Y0 + 0.12 + y * 2.3, Math.sin(a) * ray * 0.8 + 0.1);
    }
    p.needsUpdate = true;
    pts.material.opacity = vis * (0.34 + 0.22 * Math.sin(t * 0.7 + j * 2.1));
  });
  return { lots, maj };
}

// ----- Photos pour le reste de la page (posées par dir-a.css via des variables) -----
function photo(r, env, objets, { w, h, fov = 24, cam = [0, 0.25, 6], vise = [0, 0, 0], or = 1 }) {
  const s = new THREE.Scene(); s.environment = env; s.environmentIntensity = 0.95;
  eclairer(s, { or }); s.add(...objets);
  const c = new THREE.PerspectiveCamera(fov, w / h, 0.1, 50); c.position.set(...cam); c.lookAt(...vise);
  r.setPixelRatio(1); r.setSize(w, h, false); r.autoClear = true; r.render(s, c);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(r.domElement, 0, 0);
  return new Promise((ok) => cv.toBlob((b) => ok(b ? URL.createObjectURL(b) : ''), 'image/webp', 0.9));
}
async function photos(r, env) {
  const pose = (o, x, y, z, rx, ry, rz, s = 1) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.setScalar(s); return o; };
  // 1. Le jeu : les deux cartouches qu'on achète ici
  const duo = [pose(cartouche('jeu-base'), -0.5, 0.02, -0.25, -0.06, 0.34, 0.07, 0.94), pose(cartouche('habitude'), 0.4, -0.03, 0.3, -0.06, -0.26, -0.05)];
  // 2. L'Illimité : toute la collection, en éventail. Les cartouches pas encore sorties restent grises, cadenas or (jamais l'air disponibles).
  const ordre = ['jeu-base', 'habitude', 'salle', 'nutri', 'endu', 'skills'];
  const six = ordre.map((k, i) => { const a = (i - 2.5) / 2.5; return pose(cartouche(k, { eteinte: k !== 'jeu-base' && k !== 'habitude' }), a * 1.72, -Math.abs(a) * 0.2 - 0.02, -Math.abs(a) * 0.5 - i * 0.012, -0.05, -a * 0.36, -a * 0.2, 0.8); });
  // 3. Dernier appel : Habitude seule, de trois quarts
  const seule = [pose(cartouche('habitude'), 0, 0, 0, -0.1, -0.42, 0.03)];
  const [a, b, c] = await Promise.all([
    photo(r, env, duo, { w: 760, h: 520, cam: [0, 0.3, 4.05], vise: [-0.06, -0.02, 0] }),
    photo(r, env, six, { w: 1040, h: 440, cam: [0, 0.35, 5.25], vise: [0, -0.14, 0], fov: 22, or: 1.6 }),
    photo(r, env, seule, { w: 640, h: 760, cam: [0, 0.5, 3.75], vise: [0, -0.03, 0], or: 1.3 }),
  ]);
  const st = document.documentElement.style;
  if (a) st.setProperty('--vitrine-duo', `url("${a}")`);
  if (b) st.setProperty('--vitrine-six', `url("${b}")`);
  if (c) st.setProperty('--vitrine-hab', `url("${c}")`);
  if (a && b && c) document.documentElement.classList.add('vitrine-ok');
  [...duo, ...six, ...seule].forEach((o) => o.traverse((m) => { if (m.material?.map) m.material.map.dispose(); m.material?.dispose?.(); }));
}

export default async function vitrine(canvas) {
  await document.fonts.load('600 32px "Pixelify Sans"').catch(() => {});
  const r = rendu(canvas), env = studio(r);
  // les trois photos sont rendues tout de suite (synchrone), leur encodage finit plus tard : le héros n'attend pas
  photos(r, env).catch((e) => console.warn('photos de vitrine indisponibles', e));
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.autoClear = false; r.clear();

  const scene = new THREE.Scene(); scene.environment = env; scene.environmentIntensity = 0.95;
  scene.fog = new THREE.Fog(0x0d0f0e, 6.6, 10.5);
  eclairer(scene);
  const camera = new THREE.PerspectiveCamera(25, 1, 0.1, 50);
  const hab = cartouche('habitude', { reflet: !reduit }), jeu = cartouche('jeu-base', { fond: true }), salle = cartouche('salle', { eteinte: true });
  const S = socle();
  const P = poussieres();
  scene.add(S.grp, jeu, salle, hab, ...P.lots);

  // Reflet dans le socle : les mêmes cartouches, retournées sous le plan du dessus, visibles dans le seul disque (pochoir).
  const miroirScene = new THREE.Scene(); miroirScene.environment = env; miroirScene.environmentIntensity = 0.95; miroirScene.fog = scene.fog;
  const masque = new THREE.Mesh(new THREE.CircleGeometry(RS - 0.004, 96), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp }));
  masque.rotation.x = -Math.PI / 2; masque.position.y = Y0; masque.renderOrder = -1; miroirScene.add(masque);
  const M = new THREE.Group(); M.scale.y = -1; M.position.y = 2 * Y0; miroirScene.add(M);
  eclairer(M);
  const paires = [hab, jeu, salle].map((o) => {
    const c = o.clone(true), retirer = [];
    c.traverse((m) => {
      if (m.userData.pasDeMiroir) retirer.push(m);
      else if (m.isMesh) { m.material = m.material.clone(); Object.assign(m.material, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc }); }
    });
    retirer.forEach((m) => m.parent.remove(m));
    M.add(c); return [o, c];
  });

  const heros = canvas.closest('main') || canvas;
  let sx = 0, sy = 0;
  boucle(canvas, scene, camera, r, (t, w, h) => {
    const p = progresHeros(heros), tel = mobile();
    // entrée : la pièce descend dans le faisceau en tournant, ressort ; les deux autres sortent de son ombre
    const e1 = reduit ? 1 : easeOutBack(t / 1.25), a1 = reduit ? 1 : smooth(t / 0.9);
    const e2 = reduit ? 1 : easeOutBack((t - 0.28) / 1.1), e3 = reduit ? 1 : easeOutBack((t - 0.42) / 1.1);
    sx += (souris.x - sx) * 0.05; sy += (souris.y - sy) * 0.05;
    const resp = reduit ? 0 : Math.sin(t * 0.85) * 0.022;
    const hy = 0.03 + resp + (1 - e1) * 0.55;
    hab.scale.setScalar(tel ? 1.26 : 1.2);
    hab.position.set(0.02, hy, 0.35);
    hab.rotation.set(-0.1 + sy * 0.16, -0.36 + (1 - a1) * -1.1 + sx * 0.42 + p * 1.15, 0.025 + (reduit ? 0 : Math.sin(t * 0.6) * 0.008));
    const ex = tel ? 0.84 : 0.92;
    jeu.scale.setScalar(0.86 * (0.7 + 0.3 * e2));
    jeu.position.set(-ex * e2, 0.0 + (reduit ? 0 : Math.sin(t * 0.7 + 1) * 0.016) + (1 - e2) * -0.2, -1.25);
    jeu.rotation.set(-0.06, 0.5 + sx * 0.2 - p * 0.4, 0.09);
    salle.scale.setScalar(0.8 * (0.7 + 0.3 * e3));
    salle.position.set(ex * 1.02 * e3, 0.08 + (reduit ? 0 : Math.sin(t * 0.6 + 2.2) * 0.014) + (1 - e3) * -0.2, -1.75);
    salle.rotation.set(-0.05, -0.52 + sx * 0.2 - p * 0.3, -0.08);
    // ombre de contact : plus nette quand la pièce est basse
    const haut = hy - 0.03;
    S.ombre.position.set(hab.position.x + 0.03, Y0 + 0.002, hab.position.z);
    S.ombre.scale.set(1.75 + haut * 1.4, 0.62 + haut * 0.8, 1);
    S.ombre.material.opacity = 0.95 * a1 * (1 - clamp01(haut * 1.2));
    S.dessus.material.opacity = 0.55 + 0.45 * a1;
    P.maj(reduit ? 3 : t, reduit ? 1 : smooth((t - 0.6) / 1.4));
    // reflet qui balaie l'étiquette, une seule fois
    const rf = hab.userData.reflet;
    if (rf) { // une fois à l'arrivée, puis un passage discret toutes les 7 s
      const tour = t < 2.4 ? 0 : Math.floor((t - 2.4) / 7) + 1, k = clamp01(tour ? ((t - 2.4) % 7 - 5.6) / 1.2 : (t - 1.05) / 0.95);
      rf.m.opacity = k > 0 && k < 1 ? Math.sin(k * Math.PI) * (tour ? 0.32 : 0.6) : 0; rf.t.offset.x = 0.75 - k * 1.5;
    }
    // caméra : au-dessus du socle, elle descend un peu quand on défile
    const recul = Math.max(tel ? 1.3 : 1.5, (tel ? 1.14 : 1.34) / Math.max(0.3, w / Math.max(1, h))) / Math.tan((camera.fov * Math.PI) / 360);
    scene.fog.near = recul + 0.2; scene.fog.far = recul + 4.1; // la pénombre suit la caméra : le héros n'y entre jamais, quel que soit le cadre
    camera.position.set(sx * 0.25, 1.9 - p * 1.1, recul);
    camera.lookAt(0, (tel ? -0.2 : -0.43) - p * 0.25, 0);
    // passe miroir
    for (const [o, c] of paires) { c.position.copy(o.position); c.quaternion.copy(o.quaternion); c.scale.copy(o.scale); }
    r.clear(true, true, true);
    r.render(miroirScene, camera);
    r.clearDepth();
  });
}
