// Crée la fiche d'une nouvelle séance « 4 semaines » à partir de la sortie de l'algo.
//
//   node scripts/ressources/nouvelle-fiche.mjs <progression.json> <slug> [mot-clé] [séance]
//   ex. : node scripts/ressources/nouvelle-fiche.mjs /tmp/prog.json epaule-pecs-02 ÉPAULES pecs
//
// <progression.json> = sortie de usine/algo/progression4.mjs (4 semaines de buildSession, avec
// les consignes de l'app). Le script :
//   1. écrit scripts/ressources/fiches/<slug>.json avec les doses de l'algo telles quelles et
//      les textes par défaut de la séance (héros, principe, bilan, contre-indications) ;
//   2. ajoute à exercices.json chaque exercice inconnu, avec les consignes de l'app et
//      « video: null » à compléter (jamais de lien YouTube) ;
//   3. dit ce qu'il reste à relire avant de lancer generer.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = path.dirname(fileURLToPath(import.meta.url));
const [source, slug, motCle = 'ÉPAULES', seance = 'pecs'] = process.argv.slice(2);
if (!source || !slug) { console.error('Usage : nouvelle-fiche.mjs <progression.json> <slug> [mot-clé] [séance]'); process.exit(1); }
if (!/^[a-z0-9-]+$/.test(slug)) { console.error('Le slug ne prend que a-z, 0-9 et des tirets.'); process.exit(1); }

const algo = JSON.parse(fs.readFileSync(source, 'utf8'));
const cheminFiche = path.join(ici, 'fiches', `${slug}.json`);
if (fs.existsSync(cheminFiche)) { console.error(`La fiche ${slug} existe déjà.`); process.exit(1); }
const cheminBanque = path.join(ici, 'exercices.json');
const banque = JSON.parse(fs.readFileSync(cheminBanque, 'utf8'));

// Textes par séance de musculation (les « 4 déclinaisons » du Reel).
const seances = {
  pecs: { avant: 'tes pecs', quand: 'Juste avant ta séance pecs ou épaules, à la place de ton échauffement.' },
  push: { avant: 'ta séance push', quand: 'Juste avant ta séance push (pecs, épaules, triceps), à la place de ton échauffement.' },
  pull: { avant: 'ta séance pull', quand: 'Juste avant ta séance pull (dos, biceps), à la place de ton échauffement.' },
  upper: { avant: 'ta séance haut du corps', quand: 'Juste avant ta séance haut du corps, à la place de ton échauffement.' },
  // Bas du corps : une seule page par mot-clé (un formulaire Eden par mot-clé), qui couvre
  // les Reels squat, deadlift, fentes, jambes et lower : la séance de l'algo est la même.
  jambes: { avant: 'ta séance jambes', quand: 'Juste avant ta séance jambes (squat, soulevé de terre, fentes), à la place de ton échauffement.' },
};
const zones = {
  epaule: {
    nom: 'épaule', titre: 'tes épaules', frequence: 'À chaque séance du haut du corps, 2 à 3 fois par semaine.',
    contre: [
      "Tu as été opéré de l'épaule récemment.",
      'Ton épaule se déboîte ou est très instable.',
      'Tu as une déchirure de la coiffe des rotateurs non soignée.',
    ],
    autres: "l'épaule a d'autres fonctions : la rotation externe, lever le bras, l'amener derrière. Et parfois, ce qui coince vient du haut du dos",
  },
  hanche: {
    nom: 'hanche', titre: 'tes hanches', frequence: 'À chaque séance du bas du corps, 2 à 3 fois par semaine.',
    contre: [
      'Tu as une prothèse de hanche, ou tu as été opéré de la hanche récemment.',
      "Tu as une douleur dans l'aine qui revient à chaque séance.",
    ],
    autres: "la hanche a d'autres fonctions : la rotation interne, la flexion, l'extension. Et parfois, ce qui coince vient de la cheville ou du bas du dos",
  },
};
const s = seances[seance] || seances.pecs;
const z = zones[algo.zone] || { nom: algo.zone, titre: `ton ${algo.zone}`, frequence: '2 à 3 fois par semaine.', contre: [], autres: "l'articulation a d'autres fonctions" };

const buts = ['Apprendre la position', 'Pousser plus fort', 'À fond, plus court', 'Rendre la position forte'];
const semaines = algo.semaines.map((w, i) => ({
  but: buts[i],
  exercices: w.exercices.map((e) => ({ id: e.id, outil: e.outil, fin: !!e.fin, dose: e.dose })),
}));

// Exercices inconnus → ajoutés à la banque avec les consignes de l'app.
const nouveaux = [];
for (const e of algo.semaines[0].exercices) {
  if (banque[e.id]) continue;
  const c = algo.consignes?.[e.id];
  const lignes = (c?.pas_a_pas?.length ? c.pas_a_pas : (c?.fiche?.sections || []).flatMap((sec) => sec.blocks.filter((b) => b[0] === 'li').map((b) => b[1])));
  banque[e.id] = { titre: e.nom, video: null, video_label: e.nom, consignes: lignes.length ? lignes : ['À écrire.'], _a_relire: true };
  nouveaux.push(e.id);
}

const travail = algo.semaines[0].exercices.find((e) => !e.fin);
const fiche = {
  _lisez_moi: "Fiche d'une séance « 4 semaines ». node scripts/ressources/generer.mjs la transforme en ressources/<slug>.html.",
  _a_relire: ['h1', 'chapeau', 'bilan[0] (la fonction travaillée)', 'note_progression'],
  slug,
  mot_cle: motCle,
  reel: '',
  titre_onglet: `4 semaines pour ${z.titre}`,
  description: `La séance ${z.nom} avant ${s.avant}, en ${semaines[0].exercices.length} exercices, et sa progression sur 4 semaines.`,
  og_titre: `4 semaines pour ${z.titre}`,
  og_description: `La séance avant ${s.avant}, et sa progression semaine par semaine.`,
  sous_titre: `La séance ${z.nom} avant ${s.avant}`,
  h1: `4 semaines pour ${z.titre}.`,
  chapeau: `Les ${semaines[0].exercices.length} exercices de la vidéo remplacent ton échauffement. Ici, tu as <b>les consignes de chacun</b>, <b>la dose semaine par semaine</b>, et de quoi savoir si cette séance est faite pour toi.`,
  duree_max: '15 min',
  quand: s.quand,
  frequence: z.frequence,
  note_progression: 'Les semaines 1 et 2 t\'apprennent la position. Les semaines 3 et 4 la rendent <b>forte</b> : moins long, mais à fond.',
  contre_indications: [...z.contre, "Tu as une douleur vive pendant l'exercice : arrête, et va voir un professionnel de santé."],
  bilan_titre: 'Cette séance est générique. Ton blocage, lui, ne l\'est pas.',
  bilan: [
    `Cette séance travaille <b>${travail ? (banque[travail.id]?.titre || travail.nom) : 'une fonction précise'}</b>. Mais ${z.autres}.`,
    'Si ton maillon faible est ailleurs, tu vas faire ces 4 semaines sérieusement… et progresser moins que prévu. C\'est pour ça que dans le club, <b>personne ne commence sans bilan</b> : des tests articulation par articulation, puis une séance construite sur tes chiffres.',
    'Réponds à 10 questions sur ton blocage, ton sport et ce que tu as déjà essayé. En échange, je t\'envoie <b>ton bilan articulaire offert</b> et <b>ton accès gratuit à l\'app</b>.',
  ],
  formulaire: 'https://damien.eden.so/form/epaules',
  algo: { zone: algo.zone, profil: algo.profil, source: algo.source },
  semaines,
};

fs.writeFileSync(cheminFiche, JSON.stringify(fiche, null, 1) + '\n');
if (nouveaux.length) fs.writeFileSync(cheminBanque, JSON.stringify(banque, null, 2) + '\n');
console.log(`✓ fiches/${slug}.json créée`);
if (nouveaux.length) console.log(`⚠ ${nouveaux.length} exercice(s) ajouté(s) à exercices.json, à compléter (titre simple, vidéo du serveur, consignes) :\n  - ${nouveaux.join('\n  - ')}`);
console.log(`Ensuite : relis les champs _a_relire, puis node scripts/ressources/generer.mjs ${slug}`);
