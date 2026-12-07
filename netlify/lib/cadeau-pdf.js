// Carte cadeau en PDF (A5), écrite à la main : AUCUNE dépendance (PDF 1.4, polices standard Helvetica/Courier,
// encodage WinAnsi). Même contenu que la page imprimable /carte-cadeau : cartouche Habitude en pixel art (sprite
// 24×28 de jeu.html, ombrage 3 tons), prénom du destinataire, mot, code. Mise en page alignée à gauche : sans
// table de chasses on ne centre pas le texte, on le cale sur une marge.
const L = 420; // A5 en points (148 × 210 mm)
const H = 595;

// WinAnsi : Latin-1 direct + les quelques signes typographiques français hors Latin-1.
const WIN = { '€': 0x80, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '–': 0x96, '—': 0x97, 'œ': 0x9c, 'Œ': 0x8c, ' ': 0xa0 };
const enWinAnsi = (s) => {
  let out = '';
  for (const ch of String(s)) {
    const cp = ch.codePointAt(0);
    const b = WIN[ch] ?? (cp >= 0x20 && cp <= 0xff && !(cp >= 0x7f && cp < 0xa0) ? cp : null);
    if (b === null) continue; // émoji, idéogramme… : absent des polices standard, on l'omet plutôt qu'un « ? »
    const c = String.fromCharCode(b);
    out += c === '(' || c === ')' || c === '\\' ? `\\${c}` : c;
  }
  return out;
};

const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255).toFixed(3)).join(' ');
};

// Coupe un texte en lignes d'au plus `max` caractères (largeur moyenne Helvetica ≈ 0,5 × corps).
export const couper = (texte, max) => {
  const lignes = [];
  let ligne = '';
  for (const mot of String(texte).split(/\s+/).filter(Boolean)) {
    const m = mot.length > max ? `${mot.slice(0, max - 1)}…` : mot;
    if (!ligne) ligne = m;
    else if (ligne.length + 1 + m.length <= max) ligne += ` ${m}`;
    else { lignes.push(ligne); ligne = m; }
  }
  if (ligne) lignes.push(ligne);
  return lignes;
};

// Sprite Habitude (même dessin que le canvas de jeu.html, repère haut-gauche, unité u points).
const spriteHabitude = (ox, oyHaut, u) => {
  const t = ['#84612F', '#E8A020', '#FFE08A'];
  const icone = ['........', '.......X', '......XX', 'X....XX.', 'XX..XX..', '.XXXX...', '..XX....', '........'];
  const ops = [];
  const px = (x, y, w, h, col) => {
    if (w <= 0 || h <= 0) return;
    ops.push(`${rgb(col)} rg ${(ox + x * u).toFixed(2)} ${(oyHaut - (y + h) * u).toFixed(2)} ${(w * u).toFixed(2)} ${(h * u).toFixed(2)} re f`);
  };
  px(0, 1, 24, 27, '#16191A'); px(0, 0, 18, 1, '#16191A');
  px(1, 1, 16, 1, '#8A8F90'); px(1, 2, 22, 25, '#4A4F50');
  px(1, 2, 1, 25, '#6E7374'); px(1, 2, 22, 1, '#6E7374'); px(22, 2, 1, 25, '#2A2E2F'); px(1, 26, 22, 1, '#2A2E2F');
  px(3, 4, 18, 14, t[0]); px(3, 4, 17, 13, t[2]); px(4, 5, 16, 12, t[1]);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (icone[y][x] === 'X') px(8 + x, 7 + y, 1, 1, t[0]);
  px(4, 5, 3, 1, t[2]); px(4, 6, 1, 2, t[2]);
  px(11, 19, 2, 1, '#8A8F90'); px(10, 20, 4, 1, '#8A8F90');
  for (let i = 0; i < 8; i++) { px(4 + i * 2, 23, 1, 3, '#2A2E2F'); px(5 + i * 2, 23, 1, 3, '#5A5F60'); }
  return ops.join('\n');
};

// Tc (espacement) fait partie de l'état graphique et survit à ET : on le pose à chaque texte.
const txt = (police, corps, x, y, couleur, s, extra = '0 Tc ') =>
  `BT /${police} ${corps} Tf ${extra}${rgb(couleur)} rg ${x} ${y} Td (${enWinAnsi(s)}) Tj ET`;

// cadeau : { code, destinataire:{prenom}, acheteur:{prenom}, mot } → Buffer PDF.
export const carteCadeauPdf = (cadeau) => {
  const M = 36; // marge
  const ops = [];
  ops.push(`${rgb('#0D0F0E')} rg 0 0 ${L} ${H} re f`);
  ops.push(`${rgb('#E8A020')} RG 1 w ${M / 2} ${M / 2} ${L - M} ${H - M} re S`);
  ops.push(txt('F1', 9, M, H - M - 14, '#E8A020', 'MOBILITY CLUB · CARTE CADEAU', '1.2 Tc '));
  ops.push(spriteHabitude(M, H - M - 34, 5));
  // à droite du sprite : ce qu'on offre
  const xd = M + 24 * 5 + 22;
  ops.push(txt('F1', 11, xd, H - M - 60, '#A8F2D6', 'LE JEU + HABITUDE'));
  ops.push(txt('F2', 20, xd, H - M - 86, '#F5F5F3', 'À vie.'));
  ops.push(txt('F5', 10, xd, H - M - 106, '#A9ACA9', 'Ta mobilité, faite pour toi'));
  ops.push(txt('F5', 10, xd, H - M - 120, '#A9ACA9', 'et pour ton sport.'));

  let y = H - M - 34 - 28 * 5 - 44;
  const pour = couper(`Pour ${cadeau.destinataire?.prenom || ''}`, 22);
  for (const l of pour.slice(0, 2)) { ops.push(txt('F2', 28, M, y, '#F5F5F3', l)); y -= 32; }
  y -= 6;
  if (cadeau.mot) {
    for (const l of couper(cadeau.mot, 54).slice(0, 9)) { ops.push(txt('F3', 12, M, y, '#C9CBC8', l)); y -= 17; }
    y -= 2;
  }
  ops.push(txt('F5', 11, M, y, '#8E918E', `— ${cadeau.acheteur?.prenom || ''}`));

  // bloc code, ancré en bas
  const bh = 74, by = M + 52;
  ops.push(`${rgb('#1A1E1C')} rg ${M} ${by} ${L - 2 * M} ${bh} re f`);
  ops.push(`${rgb('#E8A020')} RG 1.5 w ${M} ${by} ${L - 2 * M} ${bh} re S`);
  ops.push(txt('F1', 9, M + 16, by + bh - 20, '#8E918E', 'TON CODE', '1.2 Tc '));
  ops.push(txt('F4', 30, M + 16, by + 16, '#FFE08A', cadeau.code, '6 Tc '));
  ops.push(txt('F5', 10, M, M + 26, '#A9ACA9', 'Active-le sur mobilityclub.co/activer'));
  ops.push(txt('F5', 10, M, M + 12, '#6F716E', 'Pas d’abonnement, rien à payer.'));

  const contenu = Buffer.from(ops.join('\n'), 'latin1');
  const objets = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${L} ${H}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R /F3 7 0 R /F4 8 0 R /F5 9 0 R >> >> >>`,
    null, // flux de contenu
    ...['Helvetica-Bold', 'Helvetica-BoldOblique', 'Helvetica-Oblique', 'Courier-Bold', 'Helvetica'].map(
      (f) => `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`
    ),
  ];
  const morceaux = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')];
  let pos = morceaux[0].length;
  const offsets = [];
  objets.forEach((o, i) => {
    offsets.push(pos);
    const b = o === null
      ? Buffer.concat([Buffer.from(`${i + 1} 0 obj\n<< /Length ${contenu.length} >>\nstream\n`, 'latin1'), contenu, Buffer.from('\nendstream\nendobj\n', 'latin1')])
      : Buffer.from(`${i + 1} 0 obj\n${o}\nendobj\n`, 'latin1');
    morceaux.push(b);
    pos += b.length;
  });
  const xref = [`xref\n0 ${objets.length + 1}\n0000000000 65535 f \n`, ...offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`)].join('');
  morceaux.push(Buffer.from(`${xref}trailer\n<< /Size ${objets.length + 1} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF\n`, 'latin1'));
  return Buffer.concat(morceaux);
};
