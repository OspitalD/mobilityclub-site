/* Les objets de jeu de l'app V2, recopiés tels quels du dépôt dashboard (origin/main, 15/12/2026) en UN module autonome :
     - la police 3×5            src/v2/ecrans/programme/console/glyphes35.js
     - la cartouche pixel 44×56 src/v2/ecrans/programme/console/sprite.js (construireSprite)
     - la peinture sans lissage src/v2/ecrans/programme/CartouchesPixel.jsx (peindre, collerJaquette)
     - la gemme du rang Bronze  src/v2/donnees/rangs.js (celle de l'écran « jours de série »)
     - le cadenas               src/v2/da/Verrou.jsx + verrou.css (pastille « os-verrou-cadenas », icône au trait)
   Rien n'est redessiné. Deux réglages seulement, absents de l'app : `led: false` (une cartouche pas encore sortie n'a pas de
   voyant allumé) et `gemme` (la gemme du rang à la place des trois lettres de l'étiquette, sur la même grille ; non utilisé
   par la page, qui préfère la jaquette).
   La page /jeu (?dir=d) n'importe pas ce module : elle affiche les PNG qu'il a peints, 6 fois plus fins que la grille
   (cartouche-habitude.png, cartouche-verrou-x6.png), pour que l'étagère existe aussi sans WebGL et sans script.
   Les pocket-*-336.png sont l'icône de l'app (pocket-menthe-*-1024.png) réduite, coins arrondis sur son propre contour. */

export const P35 = {
  A: ['.x.', 'x.x', 'xxx', 'x.x', 'x.x'], B: ['xx.', 'x.x', 'xx.', 'x.x', 'xx.'], C: ['.xx', 'x..', 'x..', 'x..', '.xx'], D: ['xx.', 'x.x', 'x.x', 'x.x', 'xx.'],
  E: ['xxx', 'x..', 'xx.', 'x..', 'xxx'], F: ['xxx', 'x..', 'xx.', 'x..', 'x..'], G: ['.xx', 'x..', 'x.x', 'x.x', '.xx'], H: ['x.x', 'x.x', 'xxx', 'x.x', 'x.x'],
  I: ['xxx', '.x.', '.x.', '.x.', 'xxx'], J: ['..x', '..x', '..x', 'x.x', '.x.'], K: ['x.x', 'x.x', 'xx.', 'x.x', 'x.x'], L: ['x..', 'x..', 'x..', 'x..', 'xxx'],
  M: ['x.x', 'xxx', 'xxx', 'x.x', 'x.x'], N: ['xx.', 'x.x', 'x.x', 'x.x', 'x.x'], O: ['xxx', 'x.x', 'x.x', 'x.x', 'xxx'], P: ['xx.', 'x.x', 'xx.', 'x..', 'x..'],
  Q: ['.x.', 'x.x', 'x.x', 'xx.', '.xx'], R: ['xx.', 'x.x', 'xx.', 'x.x', 'x.x'], S: ['.xx', 'x..', '.x.', '..x', 'xx.'], T: ['xxx', '.x.', '.x.', '.x.', '.x.'],
  U: ['x.x', 'x.x', 'x.x', 'x.x', 'xxx'], V: ['x.x', 'x.x', 'x.x', 'x.x', '.x.'], W: ['x.x', 'x.x', 'xxx', 'xxx', 'x.x'], X: ['x.x', 'x.x', '.x.', 'x.x', 'x.x'],
  Y: ['x.x', 'x.x', '.x.', '.x.', '.x.'], Z: ['xxx', '..x', '.x.', 'x..', 'xxx'],
  0: ['xxx', 'x.x', 'x.x', 'x.x', 'xxx'], 1: ['.x.', 'xx.', '.x.', '.x.', 'xxx'], 2: ['xx.', '..x', '.x.', 'x..', 'xxx'], 3: ['xx.', '..x', '.x.', '..x', 'xx.'],
  4: ['x.x', 'x.x', 'xxx', '..x', '..x'], 5: ['xxx', 'x..', 'xx.', '..x', 'xx.'], 6: ['.xx', 'x..', 'xxx', 'x.x', 'xxx'], 7: ['xxx', '..x', '.x.', '.x.', '.x.'],
  8: ['xxx', 'x.x', 'xxx', 'x.x', 'xxx'], 9: ['xxx', 'x.x', 'xxx', '..x', 'xx.'],
  ' ': ['...', '...', '...', '...', '...'], '+': ['...', '.x.', 'xxx', '.x.', '...'],
};
export const sansAccent = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
export function texte35(put, mot, x, y, c, k = 1) {
  [...sansAccent(mot)].forEach((ch, i) => (P35[ch] || P35[' ']).forEach((l, v) => [...l].forEach((p, u) => {
    if (p !== 'x') return;
    for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) put(x + i * 4 * k + u * k + a, y + v * k + b, c);
  })));
}

export const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const METAL = ['#3A2A14', '#84612F', '#DDBF75', '#FFF1BD'];
export const sombre = (h, k) => `#${hex(h).map((v) => Math.round(v * (1 - k)).toString(16).padStart(2, '0')).join('').toUpperCase()}`;

/* Le rang Bronze (7 jours de série) : sa gemme et ses deux couleurs, telles que dans donnees/rangs.js. */
export const BRONZE = Object.freeze({
  gemme: ['.........', '....a....', '...aca...', '..accba..', '.acbbbba.', '..abbba..', '...aba...', '....a....', '.........'],
  couleurs: ['#E0742E', '#FFC08A'],
});
export function pixelsGemme(rang = BRONZE) {
  const [b, c] = rang.couleurs, a = sombre(b, 0.55), out = [];
  rang.gemme.forEach((ligne, y) => [...ligne].forEach((ch, x) => { if (ch !== '.') out.push({ x, y, c: ch === 'a' ? a : ch === 'b' ? b : c }); }));
  return out;
}

export const LARGEUR_SPRITE = 44;
export const HAUTEUR_SPRITE = 56;
export const TEINTE_OR = ['#FFE08A', '#E8A020', '#84612F'];
export const TEINTE_ETEINTE = ['#6F716E', '#4A4D4B', '#2E3133'];

/** La cartouche de l'app : coque anthracite, fenêtre, étiquette de couleur, contacts en métal. */
export function construireSprite({ etiquette = 'PDF', teinte = TEINTE_OR, led = true, gemme = null } = {}) {
  const SW = LARGEUR_SPRITE, SH = HAUTEUR_SPRITE;
  const g = new Map();
  const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < SW && y < SH) g.set(y * SW + x, c); };
  const dedans = (x, y) => { if (x > SW - 1 - Math.max(0, 5 - y)) return false; return !((x === 0 && y === 0) || (x === 0 && y === SH - 1) || (x === SW - 1 && y === SH - 1)); };
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) if (dedans(x, y)) put(x, y, '#2A2E31');
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) if (dedans(x, y) && (!dedans(x - 1, y) || !dedans(x + 1, y) || !dedans(x, y - 1) || !dedans(x, y + 1))) put(x, y, '#121416');
  for (let y = 1; y < SH - 2; y++) put(1, y, '#41474B');
  for (let x = 1; x < SW - 7; x++) put(x, 1, '#41474B');
  for (let y = 2; y < SH - 1; y++) put(SW - 2, y, '#1A1D1F');
  for (let x = 2; x < SW - 1; x++) put(x, SH - 2, '#1A1D1F');
  for (let r = 0; r < 3; r++) for (let x = 4; x < 32; x++) put(x, 3 + r * 2, '#1E2124');
  for (let y = 9; y < 44; y++) for (let x = 3; x < SW - 3; x++) put(x, y, (y === 9 || y === 43 || x === 3 || x === SW - 4) ? '#1A1C1E' : '#0F1011');
  for (let y = 10; y < 43; y++) { put(SW - 10, y, teinte[0]); for (let x = SW - 9; x < SW - 5; x++) put(x, y, teinte[1]); put(SW - 5, y, teinte[2]); }
  if (gemme) for (const p of pixelsGemme(gemme)) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) put(10 + p.x * 2 + a, 9 + p.y * 2 + b, p.c);
  else texte35(put, etiquette, 6, 13, '#F5F5F3', 2);
  if (!gemme) {
    const v = led ? ['#3ECFA0', '#A8F2D6'] : ['#2E3133', '#2E3133'];
    put(6, 27, v[0]); put(7, 27, v[0]); put(6, 28, v[0]); put(7, 28, v[1]);
    for (let x = 10; x < 22; x++) put(x, 28, '#4A4D4B');
  }
  for (let x = 6; x < 26; x++) put(x, 39, '#4A4D4B');
  for (let x = 6; x < 18; x++) put(x, 41, '#2E3133');
  for (let y = 47; y < 53; y++) for (let x = 5; x < SW - 5; x++) put(x, y, '#151719');
  for (let i = 0; i < 11; i++) { const x = 7 + i * 3; for (let y = 48; y < 52; y++) { put(x, y, y === 48 ? METAL[3] : METAL[2]); put(x + 1, y, METAL[1]); } }
  const sprite = [];
  g.forEach((c, k) => sprite.push({ x: k % SW, y: Math.floor(k / SW), c }));
  return sprite;
}

/** Peint les pixels dans une toile à leur taille (1 pixel = 1 pixel) ; l'agrandissement se fait en CSS, sans lissage. */
export function peindre(toile, px, k = 1) {
  const ctx = toile.getContext('2d');
  ctx.clearRect(0, 0, toile.width, toile.height);
  for (const p of px) { ctx.fillStyle = p.c; ctx.fillRect(p.x * k, p.y * k, k, k); }
}

/* La jaquette (idée de Damien du 14/12) : la coque reste en pixel art, la couverture est NETTE. Toile 6 fois plus fine. */
export const FENETRE = { x: 4, y: 10, l: 30, h: 33 };
export const FIN = 6;
export function collerJaquette(toile, image) {
  const ctx = toile.getContext('2d');
  const x = FENETRE.x * FIN, y = FENETRE.y * FIN, l = FENETRE.l * FIN, h = FENETRE.h * FIN;
  const e = Math.max(l / image.width, h / image.height);
  const sl = l / e, sh = h / e;
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, (image.width - sl) / 2, (image.height - sh) * 0.15, sl, sh, x, y, l, h);
  const zone = ctx.getImageData(x, y, l, h);
  for (let r = 0; r < FIN / 2; r++) {
    for (let i = 0; i < l; i++) for (let k = 0; k < 3; k++) zone.data[(r * l + i) * 4 + k] = Math.round(zone.data[(r * l + i) * 4 + k] * 0.5);
    for (let j = 0; j < h; j++) for (let k = 0; k < 3; k++) zone.data[(j * l + r) * 4 + k] = Math.round(zone.data[(j * l + r) * 4 + k] * 0.5);
  }
  ctx.putImageData(zone, x, y);
}

/* Le cadenas de l'app (src/v2/da/Verrou.jsx + verrou.css, « os-verrou-cadenas » de 34 px) : pastille ronde, bord fin, icône au trait.
   Posé au centre de la fenêtre d'une cartouche pas encore sortie, à l'échelle de la toile fine (34 px pour une cartouche de 88 px). */
export function collerVerrou(toile) {
  const ctx = toile.getContext('2d'), u = FIN / 2;   // 1 px d'écran quand la cartouche est affichée à 88 px de large
  const cx = (FENETRE.x + FENETRE.l / 2) * FIN, cy = (FENETRE.y + FENETRE.h / 2) * FIN;
  ctx.save(); ctx.globalAlpha = 1;
  ctx.beginPath(); ctx.arc(cx, cy, 17 * u, 0, Math.PI * 2); ctx.fillStyle = '#202324'; ctx.fill();
  ctx.lineWidth = u; ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.beginPath(); ctx.arc(cx, cy, 16.5 * u, 0, Math.PI * 2); ctx.stroke();
  const k = (20 / 24) * u; ctx.translate(cx - 12 * k, cy - 12 * k); ctx.scale(k, k);
  ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#F5F5F3';
  ctx.beginPath(); ctx.roundRect(5, 11, 14, 9.5, 2.5); ctx.stroke();
  ctx.stroke(new Path2D('M8 11V8a4 4 0 0 1 8 0v3'));
  ctx.restore();
}
