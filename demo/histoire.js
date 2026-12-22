// Le contenu de la démo : chaque objection reçue (mails, formulaires d'octobre à décembre) → ce que l'app répond, montré du doigt sur l'écran.
// Écrans : captures 3× de la vraie app V2. Repères en px CSS de la capture (390 × 797, sous la barre d'état).
// q : l'objection. r : ce qu'elle devient. pt : l'endroit montré par la bulle. pl : blocs qui sortent, tournent et rentrent.
// face : blocs qui se retournent (ancien → nouveau). part : blocs qui s'en vont, découpés dans l'écran « avant ».
export const V = '#3ECFA0', O = '#E8A020', W = '#B990E0';
const onglet = { x: 167, y: 725, w: 56, h: 44 }, jour = (i) => ({ x: 16 + 52 * i, y: 205, w: 46, h: 92 }), z = (x, y, w, h) => ({ x, y, w, h });
const sport = (e, h, s, face) => ({ e, tr: 'fondu', cap: h, sub: s, pt: z(31, 334, 328, 62), [face ? 'face' : 'pl']: face ? [[28, 278, 330, 46, 12], [28, 329, 334, 72, 12], [28, 405, 334, 74, 12]] : [[28, 329, 334, 72, 12]], fin: 1 });
const ligne = (i) => [28, 157 + 56.7 * i, 334, 53, 12], garde = (n) => [27, 132, 336, 24 + 56.7 * n, 12];
const duree = (e, n, cap, sub) => ({ e, avant: 'duree-0-complete', tr: 'voile', cap, sub, pt: z(31, 136, 328, 18 + 56.7 * n), part: [3, 2, 1].slice(0, 4 - n).map(ligne), pl: [garde(n)], t: [{ x: 272, y: 116, w: 90, h: 50, nom: 'Changer encore la durée', va: 1 }], fin: 1 });
const zoneL = (i) => [29, 408.5 + 32.3 * i, 334, 30, 9];
export const HISTOIRE = [
  { id: 'quoi', q: 'Je ne sais pas quoi faire', r: 'Ma séance est déjà prête.', c: V, pas: [
    { e: 'tapes-0-aujourdhui', cap: 'Ta séance t’attend déjà.', sub: 'Trois exercices, choisis à partir de ton bilan. Tu n’as rien à décider.', pt: z(31, 343, 328, 64), pl: [[28, 339, 334, 74, 12]], t: [{ x: 146, y: 500, w: 209, h: 54, nom: 'Commencer la séance' }] },
    { e: 'tapes-0-aujourdhui', film: 'lancement', tr: 'net', cap: 'Un bouton, et c’est parti.', sub: 'Pas de réglage, pas de choix à faire.', pt: z(84, 590, 222, 34), jusque: 2.1 },
    { e: 'mob-0-reglage', tr: 'net', cap: 'Elle compte pour toi.', sub: 'La vidéo, le chrono, le repos. Tu suis.', pt: z(111, 111, 168, 168), t: [{ x: 131, y: 396, w: 128, h: 48, nom: 'Lancer le chrono' }] },
    { e: 'mob-0-reglage', film: 'chrono', tr: 'net', cap: 'Elle te dit quoi faire.', sub: 'La consigne arrive au bon moment.', pt: z(18, 492, 354, 134), tard: 3300, cote: 'b' },
    { e: 'serie-0', film: 'serie', tr: 'voile', cap: 'Et l’habitude s’installe.', sub: 'Un jour après l’autre, sans y penser.', pt: z(126, 236, 140, 106), tard: 500, cote: 'b' },
    { e: 'serie-1', tr: 'net', suite: 1, fin: 1 }] },
  { id: 'temps', q: 'Je n’ai pas le temps', r: 'Même 5 minutes, ça compte.', c: V, pas: [
    { e: 'duree-0-complete', cap: 'Ce soir, tu n’as pas 17 minutes ?', sub: 'Dis-le à l’app. Touche la durée.', pt: z(280, 129, 76, 28), t: [{ x: 272, y: 116, w: 90, h: 50, nom: 'Changer la durée' }] },
    { e: 'duree-1-menu', tr: 'fondu', cap: 'Choisis ce que tu as.', sub: '15, 10 ou 5 minutes.', pt: z(166, 160, 189, 190), pl: [[166, 160, 189, 190, 18]], t: [{ x: 170, y: 300, w: 180, h: 44, nom: '5 minutes', va: 4 }, { x: 170, y: 256, w: 180, h: 44, nom: '10 minutes', va: 3 }, { x: 170, y: 212, w: 180, h: 44, nom: '15 minutes', va: 2 }] },
    duree('duree-15', 3, 'Un exercice en moins.', 'Ta séance tient dans tes 15 minutes.'),
    duree('duree-10', 2, 'Elle garde les deux plus utiles.', 'Dix minutes, à la place de ton échauffement.'),
    duree('duree-5', 1, 'Elle garde l’essentiel.', 'Cinq minutes. Une version courte, ça compte aussi.')] },
  { id: 'mal', q: 'J’ai peur de me refaire mal', r: 'Si j’ai mal, elle s’adapte.', c: W, pas: [
    { e: 'voix-0-aujourdhui', cap: 'Ton épaule tire ?', sub: 'Tu ne sautes pas ta séance. Touche le coach.', pt: onglet, t: [{ ...onglet, nom: 'Ouvrir le coach' }] },
    { e: 'voix-1-coach', tr: 'fondu', cap: 'Dis-lui ce qui se passe.', sub: 'À voix haute, avec tes mots.', pt: z(86, 212, 218, 102), t: [{ x: 86, y: 212, w: 218, h: 102, nom: 'Parler au coach' }] },
    { e: 'voix-2-ecoute', tr: 'fondu', cap: '« J’ai mal à l’épaule droite. »', sub: 'Il t’écoute.', pt: z(66, 303, 259, 119), dans: 2300 },
    { e: 'voix-3-plan', tr: 'voile', cap: 'Il retire ce qui la charge.', sub: 'Et il garde ta mobilité.', pt: z(27, 313, 336, 177), pl: [[26, 313, 338, 59, 12], [26, 372, 338, 59, 12], [26, 431, 338, 59, 12]], t: [{ x: 160, y: 568, w: 214, h: 54, nom: 'Appliquer' }] },
    { e: 'voix-4-ajustee', tr: 'voile', cap: 'Il reste ce que tu peux faire.', sub: 'Une douleur qui dure ? Va voir un professionnel de santé.', pt: z(31, 420, 328, 46), pl: [[28, 416, 334, 52, 12]], fin: 1 }] },
  { id: 'sport', q: 'Est-ce que ça va avec mon sport ?', r: 'Elle prépare mon sport.', c: V, choix: ['Course', 'CrossFit', 'Padel'], pas: [
    sport('today-course', 'Sortie longue demain ?', 'Hanches, mollets, ischios. Elle prépare ce qui va travailler.'),
    sport('today-crossfit', 'Gym et haltéro ?', 'Haut du dos, épaules, chevilles. Avant ton WOD.', 1),
    sport('today-padel', 'Match ce soir ?', 'Rotation du buste, épaule, hanches. Avant d’entrer sur le terrain.', 1)] },
  { id: 'prog', q: 'J’ai déjà mon programme', r: 'Je garde mon programme.', c: V, pas: [
    { e: 'import-1-depot-rempli', cap: 'Garde-le.', sub: 'Colle-le ici, ou envoie une photo.', pt: z(20, 504, 350, 121), pl: [[20, 504, 350, 121, 20]], t: [{ x: 126, y: 719, w: 244, h: 56, nom: 'Envoyer mon programme' }] },
    { e: 'import-2-lecture', film: 'import', tr: 'fondu', cap: 'Elle le lit.', sub: 'Chaque séance devient une cartouche.', pt: z(114, 240, 163, 144), nu: 1, tard: 2600 },
    { e: 'import-3-apercu', tr: 'fondu', cap: 'Tes séances sont là.', sub: 'Tu vérifies, tu continues.', pt: z(37, 188, 316, 234), pl: [0, 1, 2, 3].map((i) => [36, 188 + 117.3 * i, 318, 116, 8]), t: [{ x: 126, y: 719, w: 244, h: 56, nom: 'Continuer' }] },
    { e: 'import-4-jours', tr: 'pousse', cap: 'Rangées dans ta semaine.', sub: 'Ta semaine change ? Tu échanges deux jours.', pt: z(29, 263, 332, 172), pl: [0, 1, 2].map((i) => [28, 263 + 58 * i, 334, 56, 10]), t: [{ x: 126, y: 719, w: 244, h: 56, nom: 'Activer' }] },
    { e: 'import-5-semaine-lundi', tr: 'pousse', cap: 'Lundi, jambes : tes hanches d’abord.', sub: 'Ta mobilité se place devant ta séance. Touche mardi.', pt: z(32, 406, 326, 86), pl: [[29, 402, 332, 94, 12]], t: [{ ...jour(1), nom: 'Voir mardi' }] },
    { e: 'import-6-semaine-mardi', tr: 'fondu', cap: 'Mardi, haut du corps : tes épaules.', sub: 'Tu n’as rien eu à chercher.', pt: z(32, 406, 326, 66), face: [[29, 356, 332, 42, 12]], pl: [[29, 402, 332, 74, 12]], t: [{ ...jour(0), nom: 'Revenir à lundi', va: 4 }], fin: 1 }] },
  { id: 'preuve', q: 'Comment je sais si je progresse ?', r: 'Je vois mes progrès.', c: O, pas: [
    { e: 'preuve-avant', cap: 'Ta zone la plus faible est là.', sub: 'Les hanches, à 52. C’est par elles que tu commences.', pt: z(29, 440, 332, 31), pl: [zoneL(1)], t: [{ x: 16, y: 122, w: 110, h: 64, nom: 'Refaire le bilan' }] },
    { e: 'preuve-apres', tr: 'fondu', cap: 'Tes hanches passent de 52 à 60.', sub: 'Tu refais le bilan, et tu vois. Les chiffres sont un exemple.', pt: z(29, 440, 332, 31), face: [[29, 132, 130, 46, 10], ...[0, 1, 2, 3, 4, 5].map(zoneL)], fin: 1 }] },
];
export const ACCUEIL = 'tapes-0-aujourdhui';
export const AVEC_NOM = ['tapes-0-aujourdhui', 'today-course', 'today-crossfit', 'today-padel', 'voix-0-aujourdhui', 'voix-4-ajustee'];
export const NOM_EFFACE = ['voix-1-coach', 'voix-2-ecoute', 'voix-3-plan'];
