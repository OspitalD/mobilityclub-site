import { THREE, reduit, mobile, clamp01, smooth, rendu, rectArrondi, extrude, plan, tex, charger, souris, APP_W, APP_H, K, SW, SH, BODY_W, BODY_H, BODY_D, BEV, SCREEN_Z, STATUS_H } from './kit3d.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

// ---------- d : le téléphone de l'app, mis en scène comme sur /app (même scène que la direction b) ----------
// Les objets de jeu de d (étagère, icône Pocket, cartouches) sont des images peintes avec le code de l'app : voir dir-d.css
// et assets/jeu/app/cartouche.js. Ils ne dépendent pas de ce fichier : sans WebGL, la page les garde.
// Ordinateur : trois « rails ». Le téléphone reste épinglé à droite pendant que le texte défile à gauche
// (héros + problème, les 3 sections de l'offre, le dernier appel) et son écran change par balayage net,
// calé sur la phrase qu'on lit. Téléphone : il se pose dans la place réservée de chaque section.
// Tous les écrans sont de vraies captures de l'app V2 (/sites/mc2/). Rien d'important n'attend la 3D.
const E = (n) => `/sites/mc2/${n}.webp`;
const AUJ = E('hero-aujourdhui');
const VERT = new THREE.Color(0x3ecfa0), VIOLET = new THREE.Color(0xb990e0), OR = new THREE.Color(0xe8a020);
const RATIO = BODY_W / BODY_H;
// Le bloc de la capture que le texte désigne (px de la capture, 390 x 797), relevé sur les captures elles-mêmes.
const CIBLES = {
  [AUJ]: [16, 222, 374, 570], [E('duree-1-menu')]: [164, 160, 354, 350], [E('import-5-semaine-lundi')]: [12, 166, 378, 264],
  [E('today-padel')]: [16, 222, 374, 560], [E('today-course')]: [16, 222, 374, 560], [E('mesure-test-p3')]: [18, 604, 372, 716],
  [E('mesure-bilan')]: [141, 182, 249, 218], [E('tapes-7-serie')]: [108, 226, 282, 382], [E('tapes-7a-serie-12')]: [108, 226, 282, 382],
};
const CIBLE_OR = new Set([E('mesure-bilan'), E('tapes-7-serie'), E('tapes-7a-serie-12')]);
const VERT_L = new THREE.Color(0x3ecfa0), OR_L = new THREE.Color(0xffc24a);
const easeOut = (v) => 1 - Math.pow(1 - clamp01(v), 3);
const borne = (v, a, b) => Math.min(b, Math.max(a, v));

// Écran composé (copie de kit3d.ecran) : la capture sous la barre d'état. Ici 9 captures voyagent : texture à 0,8 sur
// ordinateur (le téléphone fait ~300 px de large), 0,6 sur téléphone, pour ne pas charger la carte graphique.
function ecran(shot) {
  const s = mobile() ? 0.6 : 0.8, cv = document.createElement('canvas');
  cv.width = Math.round(APP_W * K * s); cv.height = Math.round(APP_H * K * s);
  const c = cv.getContext('2d'), rr = (x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
  c.fillStyle = '#0D0F0E'; c.fillRect(0, 0, cv.width, cv.height);
  c.imageSmoothingQuality = 'high';
  c.drawImage(shot, 0, (STATUS_H / APP_H) * cv.height, cv.width, ((APP_H - STATUS_H) / APP_H) * cv.height);
  c.scale(cv.width / APP_W, cv.height / APP_H);
  c.fillStyle = '#F5F5F3'; c.font = '600 16px -apple-system, "Helvetica Neue", sans-serif'; c.textAlign = 'center';
  c.fillText('9:41', 64, 32);
  for (let i = 0; i < 4; i++) { rr(290 + i * 5.2, 30 - (i + 1) * 2.7, 3.4, (i + 1) * 2.7, 0.8); c.fill(); }
  c.globalAlpha = 0.4; c.strokeStyle = '#F5F5F3'; c.lineWidth = 1.6; rr(334, 20.5, 24, 12, 3.5); c.stroke();
  c.globalAlpha = 1; rr(336, 22.5, 18, 8, 2); c.fill();
  c.fillStyle = 'rgba(245,245,243,.85)'; rr(APP_W / 2 - 67, APP_H - 9, 134, 5, 2.5); c.fill();
  return tex(cv);
}

// ---------- Écran : deux captures, balayage par une ligne verte fine (jamais deux textes superposés) ----------
const VERT_GL = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FRAG_ECRAN = `
uniform sampler2D tA; uniform sampler2D tB; uniform float uMix; varying vec2 vUv;
uniform vec4 uC; uniform vec3 uCc; uniform float uCa; uniform float uEp;
void main(){
  vec4 a = texture2D(tA, vUv); vec4 b = texture2D(tB, vUv);   // lues hors des branches (niveaux de mip)
  float y = 1.0 - vUv.y;
  float front = uMix * 1.16 - 0.08;
  float m = smoothstep(front - 0.0025, front + 0.0025, y);
  vec3 c = mix(b.rgb, a.rgb, m);
  float d = y - front;
  float actif = step(0.0005, uMix) * step(uMix, 0.9995);
  float ligne = exp(-abs(d) * 520.0) * 0.85 + exp(-max(d, 0.0) * 30.0) * step(0.0, d) * 0.16;
  c += vec3(0.047, 0.624, 0.352) * ligne * actif;
  // coins de visée autour du bloc dont parle le texte (boîte en px de l'app, 390 x 844)
  vec2 p = vec2(vUv.x * 390.0, y * 844.0);
  vec2 hs = (uC.zw - uC.xy) * 0.5; vec2 q = abs(p - (uC.xy + uC.zw) * 0.5) - hs;
  float L = min(15.0, min(hs.x, hs.y) * 0.8);
  float bx = 1.0 - smoothstep(uEp * 0.55, uEp * 1.45, abs(q.x));
  float by = 1.0 - smoothstep(uEp * 0.55, uEp * 1.45, abs(q.y));
  float coin = max(bx * step(-L, q.y) * step(q.y, uEp), by * step(-L, q.x) * step(q.x, uEp));
  c = mix(c, uCc, coin * uCa);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;
const FRAG_HALO = `
uniform vec3 uCol; uniform float uI; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  float d = length(vUv - 0.5) * 2.0;
  float a = max(0.0, exp(-d * d * 3.4) - 0.0334) * uI;
  a += (h(gl_FragCoord.xy) - 0.5) / 255.0 * step(0.002, a);   // grain : pas de bandes dans le noir
  gl_FragColor = vec4(uCol * a, 0.0);
}`;

function telephone() {
  const ph = new THREE.Group();
  const verreNoir = new THREE.MeshPhysicalMaterial({ color: 0x050606, metalness: 0.1, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.06 });
  const cadre = new THREE.MeshPhysicalMaterial({ color: 0x666b69, metalness: 1, roughness: 0.17, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.7 });
  ph.add(new THREE.Mesh(extrude(rectArrondi(BODY_W, BODY_H, 0.1), BODY_D, BEV, 6), [verreNoir, cadre]));
  const ilot = new THREE.Mesh(plan(0.15, 0.042, 0.021), new THREE.MeshBasicMaterial({ color: 0 }));
  ilot.position.set(0, SH / 2 - 0.036, BODY_D / 2 + BEV + 0.0022); ph.add(ilot);
  const bouton = (x, y, h) => { const m = new THREE.Mesh(extrude(rectArrondi(0.012, h, 0.005), 0.02, 0.002, 2), cadre); m.position.set(x, y, 0); ph.add(m); };
  bouton(-BODY_W / 2 - 0.006, 0.42, 0.07); bouton(-BODY_W / 2 - 0.006, 0.3, 0.12); bouton(-BODY_W / 2 - 0.006, 0.16, 0.12); bouton(BODY_W / 2 + 0.006, 0.28, 0.19);
  const geo = plan(SW, SH, 0.082);
  const U = { tA: { value: null }, tB: { value: null }, uMix: { value: 0 }, uC: { value: new THREE.Vector4(0, 0, 10, 10) }, uCc: { value: new THREE.Color() }, uCa: { value: 0 }, uEp: { value: 1 } };
  const e = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT_GL, fragmentShader: FRAG_ECRAN, toneMapped: false }));
  e.position.z = SCREEN_Z;
  const verre = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: 0, roughness: 0.04, transparent: true, opacity: 0.14, clearcoat: 1, depthWrite: false }));
  verre.position.z = SCREEN_Z + 0.0016; verre.renderOrder = 2;
  ph.add(e, verre);
  return { ph, U };
}
function halo(taille, x, y) {
  const U = { uCol: { value: new THREE.Color() }, uI: { value: 0 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT_GL, fragmentShader: FRAG_HALO, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, toneMapped: false }));
  m.scale.setScalar(taille); m.position.set(x, y, -0.5); m.renderOrder = -1;
  return { m, U };
}
// Un téléphone = un portique (position, taille) qui porte le châssis (rotation), ses deux lumières de contour et ses halos.
function portique(scene) {
  const rig = new THREE.Group(), { ph, U } = telephone();
  const l1 = new THREE.PointLight(0x3ecfa0, 0, 8, 1.6); l1.position.set(-1.8, 1.2, -1.1);
  const l2 = new THREE.PointLight(0xb990e0, 0, 7, 1.6); l2.position.set(1.9, -1.3, -0.8);
  const h1 = halo(3.1, -0.28, 0.32), h2 = halo(2.6, 0.32, -0.46);
  rig.add(ph, l1, l2, h1.m, h2.m); ph.visible = false; h1.m.visible = h2.m.visible = false; scene.add(rig);
  return { rig, ph, U, l1, l2, h1, h2, pose: null, cur: null, next: null, mix: 0, teinte: VERT.clone(), teinte2: VIOLET.clone(), box: null, ca: 0, cible: null };
}

// ---------- Poses : où se tient le téléphone, et quel écran il montre ----------
const q = (s, r = document) => r.querySelector(s);
function poses() {
  const heros = q('main.heros-jeu'), objet = q('.objet[data-ecran]'), pb = q('section.probleme'), dernier = q('section.dernier-appel');
  const offres = [...document.querySelectorAll('section.offre')].filter((o) => q('.telephone[data-ecran]', o));
  const etapes = pb ? [...pb.querySelectorAll('.puces li')] : [], liste = pb && q('.puces', pb);
  const milieu = (el) => { const b = el.getBoundingClientRect(); return b.top + b.height / 2; };
  const hautMax = (vh) => borne(vh * 0.8, 440, 640);
  // écrans d'une section de l'offre, selon l'avancée t (>0 : le repère arrive par le bas, <0 : il est passé)
  const ecransOffre = [
    (t, a, b) => (t > a ? AUJ : t > b ? E('today-padel') : E('today-course')),
    (t, a) => (t > a ? E('mesure-test-p3') : E('mesure-bilan')),
    (t, a) => (t > a ? E('tapes-7a-serie-12') : E('tapes-7-serie')),
  ];
  const teintes = [VERT, VIOLET, OR];
  const marquer = (i) => { if (!liste) return; liste.classList.toggle('b-on', i >= 0); etapes.forEach((li, k) => li.classList.toggle('b-actif', k === i)); };

  // Ordinateur : rail = téléphone épinglé au centre de l'écran entre le haut de la 1re section et le bas de la dernière
  const rail = (debut, fin, zone, etat) => ({
    geo(w, vh, vc) {
      if (!debut || !fin) return null;
      const hb = debut.getBoundingClientRect(), haut = hb.top, bas = fin.getBoundingClientRect().bottom, z = zone();
      if (!z || z[1] - z[0] < 150 || hb.width < 10 || bas - haut < 200) return null;
      const H = Math.min(hautMax(vh), (z[1] - z[0]) / 0.58);
      const cy = bas - haut < H ? (haut + bas) / 2 : borne(vc, haut + H / 2, bas - H / 2);
      return { cx: (z[0] + z[1]) / 2, cy, H, rot: -0.3 };
    },
    etat,
  });
  const zoneDe = (el) => () => { if (!el) return null; const b = el.getBoundingClientRect(); return [b.left, b.right]; };
  const zoneReserve = (el) => () => { if (!el) return null; const b = el.getBoundingClientRect(), pr = parseFloat(getComputedStyle(el).paddingRight) || 0; return [b.right - pr + 32, b.right]; };
  const bureau = [
    rail(heros, pb || heros, zoneDe(objet), (vh, vc) => {
      // chaque phrase s'allume un peu plus haut que la précédente : l'échange d'écran a le temps de se lire
      let i = -1;
      etapes.forEach((li, n) => { if (milieu(li) < vc + vh * (0.22 - 0.17 * n)) i = Math.max(i, n); });
      const fini = pb && pb.getBoundingClientRect().bottom < vc - vh * 0.2;
      marquer(fini ? -1 : i);
      return { url: [AUJ, E('duree-1-menu'), E('import-5-semaine-lundi')][Math.max(0, i)] || AUJ, teinte: VERT, viser: i >= 0 && !fini };
    }),
    rail(offres[0], offres[offres.length - 1], zoneDe(offres[0] && q('.telephone-halo', offres[0])), (vh, vc) => {
      let k = 0, best = Infinity; const ts = offres.map((o) => (milieu(q('.texte', o) || o) - vc) / vh);
      ts.forEach((t, i) => { if (Math.abs(t) < best) { best = Math.abs(t); k = i; } });
      return { url: (ecransOffre[k] || ecransOffre[0])(ts[k], k ? 0 : -0.02, -0.2), teinte: teintes[k] || VERT, viser: true };
    }),
    rail(dernier, dernier, zoneReserve(dernier), () => ({ url: AUJ, teinte: VERT, viser: true })),
  ];

  // Téléphone : posé dans la boîte réservée (l'objet du héros, les .telephone, le vide laissé dans le dernier appel)
  const pose = (boite, etat) => ({
    geo() {
      const b = boite(); if (!b || b.h < 120) return null;
      return { cx: b.x, cy: b.y + b.h / 2, H: Math.min(b.h * 0.93, (b.w * 0.86) / RATIO), rot: -0.1 };
    },
    etat,
  });
  const boiteDe = (el) => () => { if (!el) return null; const b = el.getBoundingClientRect(); if (b.width < 10) return null; return { x: b.left + b.width / 2, y: b.top, w: b.width, h: b.height }; };
  const apres = dernier && dernier.querySelectorAll('p.corps')[1];
  const boiteVide = () => {
    if (!apres) return null; const b = apres.getBoundingClientRect(); if (b.width < 10) return null; const mb = parseFloat(getComputedStyle(apres).marginBottom) || 0;
    return { x: b.left + b.width / 2, y: b.bottom + 14, w: b.width, h: mb - 28 };
  };
  const mobile = [
    pose(boiteDe(objet), () => ({ url: AUJ, teinte: VERT })),
    ...offres.map((o, k) => {
      const t = q('.telephone[data-ecran]', o);
      return pose(boiteDe(t), (vh, vc) => ({ url: (ecransOffre[k] || ecransOffre[0])((milieu(t) - vc) / vh, k ? 0.04 : 0.14, -0.08), teinte: teintes[k] || VERT, viser: true }));
    }),
    pose(boiteVide, () => ({ url: AUJ, teinte: VERT, viser: true })),
  ];
  return { bureau, mobile, marquer };
}

// ---------- Lecture : dans les suites (les 3 décisions du problème, les étapes numérotées), la ligne qu'on lit s'allume ----------
// Même geste que la liste du problème sur ordinateur et que la liste active de /app. Jamais en mouvement réduit : tout reste allumé.
// Posé au chargement du module, avant la 3D : si la capture du téléphone ne se charge pas, les listes vivent quand même.
function lecture() {
  if (reduit) return;
  const large = matchMedia('(min-width:900px)');
  const listes = [...document.querySelectorAll('section.bloc.probleme .puces, section.bloc .etapes')].map((ul) => ({ ul, pb: !!ul.closest('.probleme') }));
  if (!listes.length) return;
  let raf = 0;
  const maj = () => {
    raf = 0;
    const vh = innerHeight, repere = vh * 0.46;
    for (const L of listes) {
      const lis = [...L.ul.children].filter((li) => li.getClientRects().length);
      const b = L.ul.getBoundingClientRect();
      // la liste du problème est déjà pilotée par le téléphone sur ordinateur
      const dedans = !(L.pb && large.matches) && lis.length > 1 && b.top < vh * 0.66 && b.bottom > vh * 0.3;
      let ici = -1, mieux = Infinity;
      if (dedans) lis.forEach((li, k) => { const r = li.getBoundingClientRect(), d = Math.abs((r.top + r.bottom) / 2 - repere); if (d < mieux) { mieux = d; ici = k; } });
      L.ul.classList.toggle('d-lu', ici >= 0);
      for (const li of L.ul.children) li.classList.toggle('d-ici', ici >= 0 && li === lis[ici]);
    }
  };
  const demander = () => { if (!raf) raf = requestAnimationFrame(maj); };
  addEventListener('scroll', demander, { passive: true });
  addEventListener('resize', demander);
  maj();
}
try { lecture(); } catch (e) { /* la page reste entière sans ce geste */ }

export default async function voyageur(canvas) {
  const racine = document.documentElement;
  if (!q('.objet[data-ecran]')) return;
  racine.classList.add('gl-tel');
  const large = matchMedia('(min-width:900px)');
  let r, scene, camera;
  const textures = new Map();
  let relance = () => {};
  const demander = (url) => {
    const t = textures.get(url);
    if (t) return t === 1 ? null : t;
    textures.set(url, 1);
    charger(url).then((img) => { const tx = ecran(img); textures.set(url, tx); if (r) r.initTexture(tx); relance(); }).catch(() => {});
    return null;
  };
  let premier;
  try { premier = ecran(await charger(AUJ)); } catch (err) { racine.classList.remove('gl-tel'); throw err; }
  textures.set(AUJ, premier);

  r = rendu(canvas); scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(r);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.62; pm.dispose();
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(2.2, 3, 4); scene.add(key);
  camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60); camera.position.set(0, 0, 8); camera.updateMatrixWorld();
  const tels = [portique(scene), portique(scene)];
  const P = poses();

  // l'entrée ne se joue qu'en haut de page ; jamais en mouvement réduit (pose finale dès la 1re image)
  const t0 = performance.now(), entreeJouee = !reduit && scrollY < innerHeight * 0.5;
  let w = 0, h = 0, dernierT = t0, sx = 0, sy = 0, vide = false, raf = 0, listeAvant = null;
  const coin = new THREE.Vector3();
  const tailler = () => {
    const b = canvas.getBoundingClientRect();
    if (b.width === w && b.height === h) return;
    w = b.width; h = b.height; r.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
  };

  function image(now) {
    raf = 0; tailler();
    const dt = Math.min(0.1, (now - dernierT) / 1000); dernierT = now;
    const t = (now - t0) / 1000, vh = innerHeight, vc = vh / 2;
    const k = (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.z) / h;
    const liste = large.matches ? P.bureau : P.mobile;
    if (liste !== listeAvant) { for (const tel of tels) tel.pose = null; listeAvant = liste; }
    if (!large.matches) P.marquer(-1);
    const geos = liste.map((p) => { const g = p.geo(w, vh, vc); return g && g.cy - g.H / 2 < vh + 60 && g.cy + g.H / 2 > -60 ? g : null; });
    // attribution : un téléphone garde sa pose tant qu'elle est à l'écran
    for (const tel of tels) if (tel.pose !== null && (tel.pose >= liste.length || !geos[tel.pose])) tel.pose = null;
    geos.forEach((g, i) => {
      if (!g || tels.some((x) => x.pose === i)) return;
      const libre = tels.find((x) => x.pose === null);
      if (libre) { libre.pose = i; libre.cur = null; libre.next = null; libre.mix = 0; libre.neuf = true; libre.ca = 0; libre.cible = null; }
    });
    const e = entreeJouee ? easeOut(t / 1.15) : 1;
    sx += (souris.x - sx) * (1 - Math.exp(-dt / 0.25)); sy += (souris.y - sy) * (1 - Math.exp(-dt / 0.25));
    let vus = 0;
    for (const tel of tels) {
      const on = tel.pose !== null, g = on ? geos[tel.pose] : null;
      tel.ph.visible = tel.h1.m.visible = tel.h2.m.visible = !!g;
      tel.l1.intensity = g ? 10 : 0; tel.l2.intensity = g ? 5 : 0;
      if (!g) { tel.box = null; continue; }
      vus++;
      const etat = liste[tel.pose].etat(vh, vc);
      // écran
      const tx = demander(etat.url);
      if (!tel.cur) { if (tx) { tel.cur = etat.url; tel.U.tA.value = tel.U.tB.value = tx; tel.U.uMix.value = 0; } else { tel.U.tA.value = tel.U.tB.value = premier; } }
      else if (tel.next) {
        tel.mix = reduit ? 1 : Math.min(1, tel.mix + dt / 0.62); tel.U.uMix.value = smooth(tel.mix);
        if (tel.mix >= 1) { tel.cur = tel.next; tel.next = null; tel.U.tA.value = tel.U.tB.value; tel.U.uMix.value = 0; tel.mix = 0; }
      } else if (etat.url !== tel.cur && tx) { tel.next = etat.url; tel.U.tB.value = tx; tel.mix = 0; tel.U.uMix.value = 0; }
      const choc = tel.next && !reduit ? Math.sin(Math.PI * smooth(tel.mix)) : 0;
      // coins de visée : posés quand l'écran est installé, retirés avant tout échange
      const cb = etat.viser && !tel.next && tel.cur === etat.url && e >= 1 ? CIBLES[tel.cur] : null;
      if (cb && tel.ca < 0.02) tel.cible = tel.cur;
      const voulu = cb && tel.cible === tel.cur ? 1 : 0;
      tel.ca = reduit ? voulu : tel.ca + (voulu - tel.ca) * (1 - Math.exp(-dt / (voulu ? 0.22 : 0.07)));
      if (tel.cible && CIBLES[tel.cible]) {
        const c4 = CIBLES[tel.cible], souffle = reduit ? 0 : 1.2 * Math.sin(t * 2.4);
        tel.U.uC.value.set(c4[0] - souffle, c4[1] + STATUS_H - souffle, c4[2] + souffle, c4[3] + STATUS_H + souffle);
        tel.U.uCc.value.copy(CIBLE_OR.has(tel.cible) ? OR_L : VERT_L);
      }
      tel.U.uCa.value = tel.ca * 0.95; tel.U.uEp.value = borne((0.85 * 390 * BODY_H) / (SW * Math.max(60, g.H)), 0.8, 3);
      // teinte des halos et de la lumière de contour
      const ft = tel.neuf || reduit ? 1 : 1 - Math.exp(-dt / 0.45); tel.neuf = false;
      tel.teinte.lerp(etat.teinte, ft); tel.teinte2.lerp(etat.teinte === VIOLET ? VERT : VIOLET, ft);
      tel.l1.color.copy(tel.teinte); tel.l2.color.copy(tel.teinte2);
      tel.h1.U.uCol.value.copy(tel.teinte); tel.h1.U.uI.value = (large.matches ? 0.24 : 0.17) * e;
      tel.h2.U.uCol.value.copy(tel.teinte2); tel.h2.U.uI.value = (large.matches ? 0.15 : 0.1) * e;
      // pose
      const s = (g.H * k) / BODY_H, mob = !large.matches;
      const d = reduit ? 0 : borne((g.cy - vc) / (vh * 0.7), -1, 1);
      const pivot = d > 0 ? -d * d * (mob ? 0.5 : 0.95) : d * d * 0.22;
      const vie = reduit ? 0 : Math.sin(t * 0.6) * 0.035;
      tel.rig.position.set((g.cx - w / 2) * k, -(g.cy - h / 2) * k - (mob ? 0 : (1 - e) * 46 * k), 0);
      tel.rig.scale.setScalar(s * (0.9 + 0.1 * e) * (1 + choc * (mob ? 0.012 : 0.03)));
      tel.ph.rotation.set(reduit ? 0 : -0.05 + d * 0.16 + sy * 0.07, reduit ? 0 : g.rot + pivot - (1 - e) * 1.05 + vie + sx * 0.11 + choc * 0.09, 0);
      // boîte projetée (contrôle : le téléphone ne recouvre aucun texte)
      tel.rig.updateMatrixWorld(true);
      let l = Infinity, tp = Infinity, rr = -Infinity, bb = -Infinity;
      for (let i = 0; i < 8; i++) {
        coin.set((i & 1 ? 0.5 : -0.5) * (BODY_W + 0.03), (i & 2 ? 0.5 : -0.5) * (BODY_H + 0.03), (i & 4 ? 0.5 : -0.5) * (BODY_D + 0.03)).applyMatrix4(tel.ph.matrixWorld).project(camera);
        const px = (coin.x * 0.5 + 0.5) * w, py = (-coin.y * 0.5 + 0.5) * h;
        l = Math.min(l, px); rr = Math.max(rr, px); tp = Math.min(tp, py); bb = Math.max(bb, py);
      }
      tel.box = { l, t: tp, r: rr, b: bb, ecran: tel.next || tel.cur, mix: tel.mix };
    }
    canvas.__tel = tels.map((x) => x.box).filter(Boolean);
    if (vus || !vide) r.render(scene, camera);
    vide = !vus;
    if (!reduit && !document.hidden) raf = requestAnimationFrame(image);
  }
  relance = () => { if (!raf) raf = requestAnimationFrame(image); };
  addEventListener('resize', relance);
  addEventListener('scroll', relance, { passive: true });
  document.addEventListener('visibilitychange', relance);
  image(performance.now());
  racine.classList.add('tel-pret');
  // les autres captures se chargent ensuite, une par une, pour être prêtes avant d'y arriver
  const suite = [E('duree-1-menu'), E('import-5-semaine-lundi'), E('today-padel'), E('today-course'), E('mesure-test-p3'), E('mesure-bilan'), E('tapes-7a-serie-12'), E('tapes-7-serie')]
    .filter((u) => large.matches || !/duree|import/.test(u));
  const charge = (i) => { if (i < suite.length) { demander(suite[i]); setTimeout(() => charge(i + 1), 220); } };
  setTimeout(() => charge(0), reduit ? 300 : 1500);
}
