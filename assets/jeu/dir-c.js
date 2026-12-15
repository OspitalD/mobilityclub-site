import { THREE, reduit, mobile, clamp01, smooth, rendu, plan, tex, cartouche, boucle, charger, souris, progresHeros } from './kit3d.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

// ───────────── c : la console du Mobility Club ─────────────
// Objet original (pas une console existante) : une dalle épaisse en plastique menthe, coin coupé comme les cartouches,
// dos graphite, et une BAIE ouverte en façade : la cartouche y descend, claque, et son étiquette reste visible,
// comme une cassette derrière sa fenêtre. L'écran montre la vraie capture de l'app (jamais redessinée).

// ---------- Géométrie ----------
// Polygone aux coins adoucis : points [x, y, rayon], sens trigonométrique.
function poly(pts) {
  const s = new THREE.Shape(), n = pts.length, v = (i) => pts[(i + n) % n];
  for (let i = 0; i < n; i++) {
    const [x, y, r = 0] = v(i), [px, py] = v(i - 1), [nx, ny] = v(i + 1);
    const lp = Math.hypot(px - x, py - y), ln = Math.hypot(nx - x, ny - y), d = Math.min(r, lp / 2, ln / 2);
    const ax = x + ((px - x) / lp) * d, ay = y + ((py - y) / lp) * d, bx = x + ((nx - x) / ln) * d, by = y + ((ny - y) / ln) * d;
    if (i === 0) s.moveTo(ax, ay); else s.lineTo(ax, ay);
    if (d > 0) s.quadraticCurveTo(x, y, bx, by);
  }
  s.closePath();
  return s;
}
const rect = (w, h, r) => poly([[-w / 2, -h / 2, r], [w / 2, -h / 2, r], [w / 2, h / 2, r], [-w / 2, h / 2, r]]);
const disque = (r, n = 56) => new THREE.Shape(Array.from({ length: n }, (_, i) => new THREE.Vector2(Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r)));
// Normales lissées avec arêtes vives au-delà d'un angle : les chanfreins roulent la lumière, les faces restent franches.
function lisser(g, angle = 0.62) {
  const p = g.attributes.position, n = p.count, cos = Math.cos(angle), fn = new Float32Array(n * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    b.sub(a); c.sub(a); b.cross(c);
    for (let k = 0; k < 3; k++) { fn[(i + k) * 3] = b.x; fn[(i + k) * 3 + 1] = b.y; fn[(i + k) * 3 + 2] = b.z; }
  }
  const groupes = new Map();
  for (let i = 0; i < n; i++) {
    const k = Math.round(p.getX(i) * 2e3) + '_' + Math.round(p.getY(i) * 2e3) + '_' + Math.round(p.getZ(i) * 2e3);
    const l = groupes.get(k); if (l) l.push(i); else groupes.set(k, [i]);
  }
  const out = new Float32Array(n * 3);
  for (const l of groupes.values()) for (const i of l) {
    const ix = fn[i * 3], iy = fn[i * 3 + 1], iz = fn[i * 3 + 2], il = Math.hypot(ix, iy, iz) || 1;
    let sx = 0, sy = 0, sz = 0;
    for (const j of l) {
      const jx = fn[j * 3], jy = fn[j * 3 + 1], jz = fn[j * 3 + 2], jl = Math.hypot(jx, jy, jz);
      if (jl && (ix * jx + iy * jy + iz * jz) / (il * jl) > cos) { sx += jx; sy += jy; sz += jz; }
    }
    const sl = Math.hypot(sx, sy, sz) || 1;
    out[i * 3] = sx / sl; out[i * 3 + 1] = sy / sl; out[i * 3 + 2] = sz / sl;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return g;
}
// Dalle extrudée entre z0 et z1 : le contour dessiné est le flanc, le chanfrein rentre vers les faces.
function dalle(shape, z0, z1, bevel, segs = 6, courbe = 10) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: z1 - z0 - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: segs, curveSegments: courbe });
  g.translate(0, 0, z0 + bevel);
  return lisser(g);
}

// ---------- La console ----------
const W = 1.84, H = 2.96, HAUT = H / 2, ZF = 0.27, ZB = -0.17;
const S_CART = 0.9, Y_CART = HAUT - 0.47, Z_CART = 0.14;      // cartouche enfichée
const BAIE_L = 0.96, BAIE_Y = 0.79;                            // baie ouverte en façade
const VITRE_HAUT = 0.84, VITRE_H = 1.4, VITRE_L = 1.58;
const EC_L = 1.38, EC_H = 1.15, EC_Y = VITRE_HAUT - 0.105 - EC_H / 2;

function consoleMC(shot) {
  const grp = new THREE.Group();
  const R = 0.3, C = 0.24;
  const menthe = new THREE.MeshPhysicalMaterial({ color: 0x2db389, roughness: 0.42, clearcoat: 0.85, clearcoatRoughness: 0.1, sheen: 0.35, sheenColor: 0xd9fff1, sheenRoughness: 0.5 });
  const graphite = new THREE.MeshPhysicalMaterial({ color: 0x17191a, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const gomme = new THREE.MeshPhysicalMaterial({ color: 0x1d2021, roughness: 0.62 });
  const verre = new THREE.MeshPhysicalMaterial({ color: 0x050606, roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.25 });
  const violet = new THREE.MeshPhysicalMaterial({ color: 0xa97fe0, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1, sheen: 0.3, sheenColor: 0xe6d2f7 });
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; grp.add(m); return m; };

  // coque : façade menthe (avec la baie) sur un dos graphite, le joint entre les deux reste lisible
  const contour = (baie) => poly([
    [-W / 2, -HAUT, R], [W / 2, -HAUT, R], [W / 2, HAUT - C, 0.07], [W / 2 - C, HAUT, 0.07],
    ...(baie ? [[BAIE_L / 2, HAUT, 0.09], [BAIE_L / 2, BAIE_Y, 0.07], [-BAIE_L / 2, BAIE_Y, 0.07], [-BAIE_L / 2, HAUT, 0.09]] : []),
    [-W / 2, HAUT, R],
  ]);
  add(dalle(contour(true), -0.045, ZF, 0.06, 8), menthe);
  add(dalle(contour(false), ZB, 0.025, 0.06, 8), graphite);

  // face de verre noir : elle porte l'écran et recouvre le bas de la baie (la cartouche glisse dessous)
  add(dalle(rect(VITRE_L, VITRE_H, 0.14), ZF - 0.02, ZF + 0.012, 0.01, 3), verre, 0, VITRE_HAUT - VITRE_H / 2, 0);

  // écran : la vraie capture de l'app, recadrée sur la séance du jour
  const k = mobile() ? 2 : 3, cv = document.createElement('canvas'); cv.width = 346 * k; cv.height = 288 * k;
  const c = cv.getContext('2d'); c.fillStyle = '#0D0F0E'; c.fillRect(0, 0, cv.width, cv.height);
  c.drawImage(shot, 22 * 3, 276 * 3, 346 * 3, 288 * 3, 0, 0, cv.width, cv.height);
  const ecr = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex(cv) }, uOuvre: { value: 0 }, uCols: { value: 0 }, uGain: { value: 1 }, uScan: { value: -1 }, uRetro: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D map; uniform float uOuvre, uCols, uGain, uScan, uRetro; varying vec2 vUv;
      void main(){
        vec3 c;
        if (uCols > 0.5) { vec2 n = vec2(uCols, floor(uCols / 1.2 + 0.5)); c = textureLod(map, (floor(vUv * n) + 0.5) / n, 0.0).rgb; }
        else c = texture2D(map, vUv).rgb;
        float d = abs(vUv.y - 0.5) * 2.0;
        float ouvert = step(d, uOuvre);
        float bord = smoothstep(0.05, 0.0, abs(d - uOuvre)) * step(0.001, uOuvre) * step(uOuvre, 0.999);
        float balai = smoothstep(0.07, 0.0, abs(vUv.y - uScan)) * 0.22;
        vec3 fond = vec3(0.010, 0.022, 0.018) * uRetro;
        vec3 col = mix(fond, c * uGain + balai * vec3(0.24, 0.81, 0.63), ouvert) + bord * vec3(0.55, 0.95, 0.80);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
    toneMapped: false,
  });
  const em = new THREE.Mesh(plan(EC_L, EC_H, 0.05), ecr); em.position.set(0, EC_Y, ZF + 0.0128); grp.add(em);
  // reflet de la vitre : une bande claire en biais, très légère
  const rv = document.createElement('canvas'); rv.width = rv.height = 256;
  const rc = rv.getContext('2d'), gr = rc.createLinearGradient(0, 256, 256, 0);
  gr.addColorStop(0.42, 'rgba(255,255,255,0)'); gr.addColorStop(0.56, 'rgba(255,255,255,.9)'); gr.addColorStop(0.6, 'rgba(255,255,255,.25)'); gr.addColorStop(0.74, 'rgba(255,255,255,.5)'); gr.addColorStop(0.8, 'rgba(255,255,255,0)');
  rc.fillStyle = gr; rc.fillRect(0, 0, 256, 256);
  const reflet = new THREE.MeshBasicMaterial({ map: tex(rv), transparent: true, opacity: 0.05, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
  const rm = new THREE.Mesh(plan(EC_L, EC_H, 0.05), reflet); rm.position.set(0, EC_Y, ZF + 0.0136); rm.renderOrder = 2; grp.add(rm);

  // voyant, dans la marge basse de la vitre
  const voyant = new THREE.MeshBasicMaterial({ color: 0x1c2120, toneMapped: false });
  const vm = new THREE.Mesh(new THREE.CircleGeometry(0.02, 20), voyant); vm.position.set(-VITRE_L / 2 + 0.14, VITRE_HAUT - VITRE_H + 0.072, ZF + 0.0128); grp.add(vm);
  const hv = document.createElement('canvas'); hv.width = hv.height = 64;
  const hc = hv.getContext('2d'), hg = hc.createRadialGradient(32, 32, 0, 32, 32, 32);
  hg.addColorStop(0, 'rgba(62,207,160,.9)'); hg.addColorStop(0.3, 'rgba(62,207,160,.35)'); hg.addColorStop(1, 'rgba(62,207,160,0)');
  hc.fillStyle = hg; hc.fillRect(0, 0, 64, 64);
  const halo = new THREE.MeshBasicMaterial({ map: tex(hv), transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
  const hm = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), halo); hm.position.copy(vm.position); hm.position.z += 0.001; hm.renderOrder = 3; grp.add(hm);

  // croix : posée sur un plateau rond en léger relief
  const yC = -1.0, xC = -0.46;
  add(dalle(disque(0.345), ZF - 0.02, ZF + 0.014, 0.012, 3, 40), menthe, xC, yC, 0);
  const a = 0.088, b = 0.25, q = 0.04;
  const croix = poly([[-a, -b, q], [a, -b, q], [a, -a, 0], [b, -a, q], [b, a, q], [a, a, 0], [a, b, q], [-a, b, q], [-a, a, 0], [-b, a, q], [-b, -a, q], [-a, -a, 0]]);
  add(dalle(croix, ZF, ZF + 0.085, 0.022, 5, 6), violet, xC, yC, 0);
  add(dalle(disque(0.05), ZF + 0.06, ZF + 0.088, 0.008, 2, 24), new THREE.MeshPhysicalMaterial({ color: 0x8a5fc4, roughness: 0.45 }), xC, yC, 0);

  // deux boutons : un grand, un petit, alignés sur la croix
  const bouton = (x, r) => {
    add(dalle(disque(r + 0.022), ZF - 0.02, ZF + 0.006, 0.005, 2, 40), graphite, x, yC, 0);
    return add(dalle(disque(r), ZF, ZF + 0.09, 0.034, 6, 40), violet, x, yC, 0);
  };
  const b1 = bouton(0.58, 0.165), b2 = bouton(0.2, 0.115);

  // bas de façade : une seule fente de haut-parleur, centrée
  add(dalle(rect(0.46, 0.05, 0.025), ZF - 0.02, ZF + 0.004, 0.003, 2), gomme, 0, -1.335, 0);

  // tranche droite : deux touches de volume
  for (const y of [0.42, 0.14]) { const g = dalle(rect(0.085, 0.2, 0.035), -0.014, 0.014, 0.008, 3); g.rotateY(Math.PI / 2); add(g, gomme, W / 2 + 0.004, y, 0.125); }

  return { grp, ecr, reflet, voyant, halo, b1, b2 };
}

// ---------- Éclats de pixels au claquement ----------
function eclats() {
  const grp = new THREE.Group(), geo = new THREE.PlaneGeometry(1, 1), teintes = [0xffe08a, 0xe8a020, 0xa8f2d6, 0xffffff];
  const liste = [];
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: teintes[i % 4], toneMapped: false, transparent: true }));
    const cote = i % 2 ? 1 : -1, r = (i * 0.618) % 1, r2 = (i * 0.381 + 0.3) % 1;
    m.userData = { x: cote * (BAIE_L / 2 - 0.02 + r * 0.06), vx: cote * (0.5 + r * 1.7), vy: 1.3 + r2 * 2.0, vz: 0.3 + r * 0.6, t: 0.34 + r2 * 0.3, g: 0.042 + (i % 3) * 0.016 };
    m.visible = false; grp.add(m); liste.push(m);
  }
  const pas = 0.035, cale = (v) => Math.round(v / pas) * pas;
  return { grp, maj(tau, amorce) {
    for (const m of liste) {
      if (amorce) { m.visible = true; m.position.set(0, 0, -0.1); m.scale.setScalar(1e-4); continue; }   // 1re image : le programme se compile hors du choc
      const u = m.userData, on = tau > 0 && tau < u.t;
      m.visible = on; if (!on) continue;
      m.position.set(cale(u.x + u.vx * tau), cale(HAUT + 0.02 + u.vy * tau - 4.6 * tau * tau), cale(Z_CART + 0.12 + u.vz * tau));
      const s = tau / u.t > 0.6 ? u.g * 0.55 : u.g; m.scale.set(s, s, 1);
    }
  } };
}

export default async function consoleJeu(canvas) {
  await document.fonts.load('600 32px "Pixelify Sans"').catch(() => {});
  const shot = await charger(canvas.parentElement.dataset.ecran || '/sites/mc2/hero-aujourdhui.webp');
  const r = rendu(canvas), scene = new THREE.Scene();
  r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.0;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;

  // lumière : une clé franche en haut à gauche (ombres portées), deux contre-jours violet et or, le reste vient de la pièce
  const pm = new THREE.PMREMGenerator(r);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.42; pm.dispose();
  const cle = new THREE.SpotLight(0xfff3e2, 150, 0, 0.42, 0.85, 2); cle.position.set(-2.7, 4.3, 5.4); cle.target.position.set(-0.15, 0.55, 0); cle.castShadow = true;
  cle.shadow.mapSize.set(mobile() ? 1024 : 2048, mobile() ? 1024 : 2048);
  cle.shadow.camera.near = 3; cle.shadow.camera.far = 12; cle.shadow.bias = -0.0005; cle.shadow.normalBias = 0.01; cle.shadow.radius = 1.6;
  const appoint = new THREE.DirectionalLight(0xdfeee8, 0.5); appoint.position.set(3, 0.5, 4);
  const contre1 = new THREE.PointLight(0xb990e0, 16, 9, 1.6); contre1.position.set(2.6, 0.4, -1.5);
  const contre2 = new THREE.PointLight(0xe8a020, 9, 9, 1.6); contre2.position.set(-2.2, 2.6, -1.3);
  const dessous = new THREE.PointLight(0x3ecfa0, 5, 6, 1.6); dessous.position.set(0.6, -2.6, 1.2);
  const lueur = new THREE.PointLight(0x7fe6c4, 0, 2.6, 1.8); lueur.position.set(0, EC_Y, ZF + 0.55);
  scene.add(cle, cle.target, appoint, contre1, contre2, dessous);
  const camera = new THREE.PerspectiveCamera(26, 1, 1, 30);

  const { grp, ecr, reflet, voyant, halo, b1, b2 } = consoleMC(shot);
  const hab = cartouche('habitude'); hab.scale.setScalar(S_CART);
  hab.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; if (m.geometry.type === 'ConeGeometry') m.visible = false; } });
  const px = eclats();
  const racine = new THREE.Group(); racine.add(grp, hab, px.grp, lueur); scene.add(racine);
  const heros = canvas.closest('main') || canvas;
  const U = ecr.uniforms, tan = Math.tan((camera.fov / 2) * Math.PI / 180);

  // Chronologie : la cartouche descend (0,28 → 0,78 s), claque, l'écran démarre (0,86 → 1,4 s), reflet jusqu'à 2,1 s.
  // Un toucher sur la console éjecte la cartouche et rejoue l'enfichage.
  const T0 = 0.28, T1 = 0.78, CHUTE = 1.1, TB = T1 + 0.08, EJ = 0.42;
  let sx = 0, sy = 0, base = 0, ej = -1, tNow = 0, vues = 0;
  const rayon = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const touche = (ev) => { const b = canvas.getBoundingClientRect(); ndc.set(((ev.clientX - b.left) / b.width) * 2 - 1, -((ev.clientY - b.top) / b.height) * 2 + 1); rayon.setFromCamera(ndc, camera); return rayon.intersectObject(grp, true).length > 0; };
  if (!reduit) {
    canvas.addEventListener('click', (ev) => { if (ej < 0 && tNow - base > 1.9 && touche(ev)) ej = tNow; });
    if (matchMedia('(hover:hover)').matches) canvas.addEventListener('pointermove', (ev) => { canvas.style.cursor = touche(ev) ? 'pointer' : ''; }, { passive: true });
  }
  // Cliché de la console au repos, posé à côté du dernier bouton d'achat (ordinateur) : le même objet referme la page.
  const grand = matchMedia('(min-width:900px)');
  let cliche = false;
  const clicher = (w, h) => {
    cliche = true;
    const L = 440, Ht = 700, pr = r.getPixelRatio();
    const rp = racine.position.clone(), rr = racine.rotation.clone(), cp = camera.position.clone(), cq = camera.quaternion.clone();
    racine.position.set(0, 0, 0); racine.rotation.set(-0.02, -0.5, 0.045);
    hab.position.set(0, Y_CART, Z_CART); px.maj(-1); U.uRetro.value = 1; U.uOuvre.value = 1; U.uCols.value = 0; U.uGain.value = 1; U.uScan.value = -1;
    lueur.intensity = 1.1; voyant.color.setHex(0x7df0c8); halo.opacity = 0.9; reflet.opacity = 0.07;
    r.setPixelRatio(1); r.setSize(L, Ht, false); camera.aspect = L / Ht; camera.updateProjectionMatrix();
    const dH = HAUT + 0.14, d = Math.max(dH / tan, 1.16 / (tan * camera.aspect));
    camera.position.set(0.25, 0.8, d); camera.lookAt(0, 0.03, 0);
    r.render(scene, camera);
    try { document.documentElement.style.setProperty('--c-console', `url(${canvas.toDataURL('image/png')})`); } catch { /* sans cliché, la plaque reste entière */ }
    r.setPixelRatio(pr); r.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
    racine.position.copy(rp); racine.rotation.copy(rr); camera.position.copy(cp); camera.quaternion.copy(cq);
  };
  // si le héros sort de l'écran avant la fin de l'allumage, le cliché est pris à ce moment-là (la boucle remet tout en place à la prochaine image)
  let lw = 0, lh = 0;
  new IntersectionObserver((en) => { if (!en[0].isIntersecting && !cliche && grand.matches && lw > 0 && vues >= 2) clicher(lw, lh); }).observe(canvas);
  boucle(canvas, scene, camera, r, (t, w, h) => {
    tNow = t; lw = w; lh = h;
    if (vues < 2) { base = t; vues++; }             // l'horloge de la scène part quand la 1re image est réellement affichée
    let e = -1;                                     // éjection en cours : 0 → 1
    if (ej >= 0) { e = (t - ej) / EJ; if (e >= 1) { base = t - T0; ej = -1; e = -1; } }
    const jeu = e < 0, ts = t - base;
    const p = progresHeros(heros), tau = reduit ? 9 : jeu ? ts - T1 : -1, tb = reduit ? 9 : jeu ? ts - TB : -1;
    sx += (souris.x - sx) * 0.06; sy += (souris.y - sy) * 0.06;

    // cartouche : léger élan, chute qui accélère, butée, ressort
    let dy = 0;
    if (!reduit) {
      if (!jeu) dy = (CHUTE + 0.07) * (1 - Math.pow(1 - e, 3));
      else if (ts < T0) dy = CHUTE + 0.07 * smooth(ts / T0);
      else if (ts < T1) { const u = (ts - T0) / (T1 - T0); dy = (CHUTE + 0.07) * (1 - u * u * u); }
      else dy = -0.055 * Math.exp(-9 * tau) * Math.sin(27 * tau);
    }
    hab.position.set(0, Y_CART + dy, Z_CART);
    const choc = tau > 0 && tau < 2 ? Math.exp(-7.5 * tau) : 0;
    px.maj(reduit ? -1 : tau, vues < 2 && !reduit);

    // écran : rétroéclairage qui hésite, trait qui s'ouvre, mosaïque 16 bits qui se précise, balayage
    const ferme = jeu ? 0 : clamp01(e / 0.22);       // à l'éjection, l'image se referme en un trait
    U.uRetro.value = !jeu ? (e < 0.3 ? 1 : 0) : tb <= 0 ? 0 : tb < 0.035 ? 1 : tb < 0.065 ? 0.15 : 1;
    U.uOuvre.value = !jeu ? 1 - ferme : tb < 0.08 ? 0 : tb < 0.14 ? 0.014 : 1 - Math.pow(1 - clamp01((tb - 0.14) / 0.14), 3);
    U.uCols.value = !jeu ? 0 : tb < 0.25 ? 14 : tb < 0.34 ? 28 : tb < 0.42 ? 56 : tb < 0.5 ? 112 : 0;
    U.uGain.value = !jeu || tb > 3 ? 1 : 1 + 0.75 * Math.exp(-Math.max(0, tb - 0.14) * 5);
    U.uScan.value = tb > 0.28 && tb < 0.8 ? 1.08 - ((tb - 0.28) / 0.52) * 1.16 : -1;
    const lum = reduit ? 1 : !jeu ? 1 - ferme : clamp01((tb - 0.08) / 0.22);
    lueur.intensity = lum * (1.1 + (jeu ? 1.6 * Math.exp(-Math.max(0, tb - 0.14) * 3) : 0));
    const vOn = reduit || tau > 0.04 || (!jeu && e < 0.15);
    voyant.color.setHex(vOn ? 0x7df0c8 : 0x1c2120); halo.opacity = vOn ? 0.85 + (reduit ? 0 : 0.15 * Math.sin(t * 2.2)) : 0;
    reflet.opacity = reduit ? 0.07 : 0.03 + 0.05 * lum + 0.2 * Math.max(0, Math.sin(clamp01((tb - 0.7) / 0.6) * Math.PI));
    // les boutons s'enfoncent d'un cran au choc
    b1.position.z = -0.02 * choc * Math.max(0, Math.sin(tau * 16)); b2.position.z = -0.02 * choc * Math.max(0, Math.sin(tau * 16 - 0.6));

    // pose : trois quarts tourné vers le texte, la console encaisse le choc puis flotte
    const recul = choc * Math.sin(19 * tau) - (jeu ? 0 : 0.5 * Math.sin(Math.PI * e) * (1 - e));
    const fl = reduit ? 0 : Math.sin(t * 1.05) * 0.028;
    racine.position.set(0, fl - 0.1 * recul, 0);
    racine.rotation.set(-0.02 + sy * 0.16 + 0.03 * recul, -0.44 + sx * 0.42 + p * 0.55 + (reduit ? 0 : Math.sin(t * 0.55) * 0.03), 0.045 + 0.012 * choc * Math.sin(23 * tau));

    // cadrage : large tant que la cartouche est en l'air, puis on se rapproche au claquement
    const large = reduit ? 0 : !jeu ? smooth(e) : 1 - smooth((ts - T0 - 0.08) / (T1 - T0 + 0.2));
    const hautObj = HAUT + 0.17 + large * (CHUTE + 0.25), basObj = -HAUT - 0.03, demiH = (hautObj - basObj) / 2 + 0.07, demiL = 1.13;
    const dist = Math.max(demiH / tan, demiL / (tan * (w / Math.max(1, h)))) - 0.16 * choc;
    const cy = (hautObj + basObj) / 2;
    camera.position.set(0.25, cy + 0.75, dist); camera.lookAt(0, cy, 0);
    if (!cliche && grand.matches && w > 0 && jeu && (reduit || ts > 2.3)) clicher(w, h);
  });
}
