// Les 52 avis, le tri par thème et le quiz de trois questions.
const AVIS = [
  ["« Ce soir, première séance sans douleur. Après presque 5 ans à me limiter et à avoir mal dès que je marchais plus de 500 m, je repousse mes limites de plus en plus. »", "Lisa"],
  ["« En plein WOD : “tiens, je n’ai même pas mis mes genouillères”. Depuis des mois je les mettais par peur que mes genoux lâchent. Là, sans y penser, je les ai laissées. Et ça ne fait qu’un mois. »", "Henry"],
  ["« Plus aucune douleur lombaire, et j’ai repris la course cette semaine. »", "Mickael"],
  ["« Grâce au Mobility Fondation, j’ai enlevé une douleur de hanche que je traînais depuis deux ans. »", "Julien"],
  ["« Après 5 jours de routines, une vraie diminution des douleurs à l’épaule et au coude. »", "François"],
  ["« En peu de temps, plus aucune douleur pendant mes matchs de padel. Les RACs et les routines sont redoutablement efficaces. »", "Marie"],
  ["« Avec la mobilité, on récupère bien plus vite. Épaule blessée : 23 jours et c’est réglé, là où ça aurait pris des mois. »", "David"],
  ["« Grosse différence aux hanches : le pincement a largement diminué, je ne le sens presque plus. J’ai gagné en souplesse et en amplitude. »", "Antoine"],
  ["« Le mouvement dynamique plus les fondations… je vais peut-être annuler mon rendez-vous chez le médecin du sport. Affaire à suivre. »", "Sophie"],
  ["« J’utilise la routine sur mes warm-ups, sur recommandation de mon kiné. J’en ressors sans douleur, et je commence à prendre en amplitude. »", "Nicolas"],
  ["« Après deux semaines, j’arrive enfin à toucher mes pieds jambes tendues — pour la première fois de ma vie. »", "Camille"],
  ["« J’arrive presque à m’accroupir jusqu’au sol et à tenir la position. Il y a un mois, c’était impossible. »", "Maxime"],
  ["« Le Mobility Club m’a rendue plus forte sur mes articulations problématiques et a débloqué ma mobilité générale. Plus flexible, plus mobile, plus résiliente. »", "Laura"],
  ["« Niveau épaules, j’ai débloqué une nouvelle mobilité sans douleur. Et je tiens enfin un deep squat pieds serrés. »", "Léa"],
  ["« Je ne peux plus m’en passer : je me sens beaucoup plus libre et plus souple dans mes mouvements. »", "Alice"],
  ["« En fin de séance, un squat complet sans aide, sans douleur ni difficulté — ce qui était impossible avant. Grosse, grosse satisfaction. »", "Hugo"],
  ["« Blessé au genou et à la cheville, je cherchais à tout remobiliser. Vu la banque d’exercices ici, j’ai trouvé mon bonheur. Vraiment surpris du travail. »", "Romain"],
  ["« J’ai gagné de l’amplitude sur mon squat, et un bien meilleur alignement du bassin quand je travaille le grand écart. »", "Clément"],
  ["« Mes épaules commencent à se débloquer, je le ressens autant au JJB qu’à la musculation. »", "Sarah"],
  ["« En 3 mois : je progresse sans me blesser, mes lombalgies et mes genoux sont gérés, et mon deadlift est passé de 70 à 95 kg. »", "Guillaume"],
  ["« Squat lourd : un PR plutôt facile et surtout 0 douleur. Reprise de la course : des foulées vraiment souples. »", "Pauline"],
  ["« 3 semaines de mobilité et je me sens tellement à l’aise que j’ai passé mon PR au snatch aujourd’hui. »", "Vincent"],
  ["« Grâce aux rotations, aucune gêne en chin-ups — le coude, d’habitude — ni en front lever. »", "Manon"],
  ["« RAC + PAILs/RAILs genoux : de super sensations de “libération” sur mes squats lourds, et bien plus de facilité sur mes sauts. »", "Thomas"],
  ["« 4 entraînements par semaine et je progresse encore : environ 106 kg au deadlift, et plus aucune douleur au dos ni aux genoux. »", "Baptiste"],
  ["« 15-20 min de mobilité avant ma séance, ça a vraiment tout changé dans mes entraînements. »", "Émilie"],
  ["« La séance épaule m’a permis de relancer des balles bien plus efficacement, et sans douleur. »", "Lucas"],
  ["« Je suis allé faire une séance de CrossFit. Tu n’imagines pas ma satisfaction quand la coach a dit que j’avais une bonne mobilité. »", "Cyril"],
  ["« Coach sportif à Paris, spécialisé dans le mouvement, j’étais curieux de la méthode de Damien. Parce que oui, les coachs aussi se font coacher. »", "Valentin"],
  ["« Fracture du scaphoïde il y a 3 ans. Vu mes progrès sur les chevilles, je sais que c’est possible — ça me motive à continuer. »", "Chloé"],
  ["« Content d’avoir franchi le pas : j’ai le sentiment de faire du bien à mon corps et de mieux gérer les blessures. »", "Geoffroy"],
  ["« Un accompagnement au top : de l’écoute, des conseils personnalisés, des routines adaptées, et le tout dans la bonne humeur. Que demander de plus ? »", "Adrien"],
  ["« On adore : tous les outils réunis au même endroit, assemblés et enseignés intelligemment pour se réparer ou performer. »", "Karin"],
  ["« J’avais peur que les séances soient trop longues. L’appel avec Damien m’a rassuré : on adapte la mobilité à sa vie, pas l’inverse. »", "Julie"],
  ["« Routine poignet suivie en entier — très fier. Grosse progression après une première séance où je n’avais même pas pu terminer les exercices. »", "Théo"],
  ["« En trois semaines : plus de fluidité, moins de tensions, une meilleure conscience corporelle. Et fini les réveils raide comme un balai. »", "Alexandre"],
  ["« Même dans ma posture de tous les jours, je ressens le changement. »", "Caroline"],
  ["« 15 min avant la séance et j’ai les jambes moins lourdes, moins de charge sur les lombaires. Un vrai bien-être. »", "Mathilde"],
  ["« Le plus beau, c’est de se sentir bien dans son corps et dans sa tête, au quotidien. »", "Éloïse"],
  ["« Sentir la différence, et surtout n’avoir aucune douleur : c’est un vrai plus dans ma pratique au quotidien. »", "Quentin"],
  ["« Format parfait : c’est quasiment tout ce que j’utilise, parce que sinon “pas le temps”. Et toutes les articulations y passent. »", "Céline"],
  ["« J’ai pris goût à commencer ma journée par le breathwork puis les hanches — ça éveille tous les sens pour bien démarrer. »", "Benjamin"],
  ["« Appli super intuitive : la vidéo qui correspond à l’exercice, les consignes de temps, le timer. Top de chez top. »", "Anaïs"],
  ["« Un mois au club : la mobilité fait enfin partie de mon quotidien, je comprends mieux mon corps et mes douleurs. Ma plus grosse progression : les rotations de genou. T’as créé quelque chose de grand. »", "Victor"],
  ["« En 6 mois, j’ai grandi. Mes chevilles vont de mieux en mieux, mes douleurs musculaires ont disparu — en plus du foot à haut niveau. Et un meilleur squat en muscu. »", "Éloïse"],
  ["« Une infiltration m’avait laissé une épaule faible. Elle est redevenue forte et stable, je n’ai quasiment plus jamais mal. Meilleur investissement de temps que j’ai fait. »", "Fabien"],
  ["« Un pote m’a lancé “waouh, tu descends bas sur tes squats”. Il y a 8 mois, j’en étais incapable sans avoir mal au dos. Le boulot sur les hanches est démentiel. »", "Élodie"],
  ["« En 1 mois : gain de mobilité et moins de douleurs aux hanches. Là où j’avais mal après chaque squat, je sors d’une compétition de CrossFit tout neuf. »", "Rémi"],
  ["« En une semaine : plus aucune douleur en muscu, plus de raideur au réveil, et de bien meilleurs squats. Juste en bougeant correctement. »", "Audrey"],
  ["« Après 3 mois : quasiment plus de douleur malgré le sport de haut niveau. Ce matin, je suis allée courir… pour le plaisir. 20 min par jour, des bienfaits de fou. »", "Éloïse"],
  ["« Depuis le club : bien moins de douleurs même en pratique intensive, chevilles plus mobiles, hanches plus fortes. 15 min par jour, 4 à 5 fois par semaine. »", "Loïc"],
  ["« Bras plus stable en natation, squat sans douleur de hanche, plus d’amplitude au deadlift — et je peux bouger n’importe comment sans réveiller mon dos. »", "Margaux"]
];
const THEMES = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [10, 11, 12, 13, 14, 15, 16, 17, 18], [46, 47, 45, 43, 48, 49, 50, 51, 44], [19, 20, 21, 22, 23, 24, 25, 26], [27, 28, 29, 30, 31, 32, 33, 34], [35, 36, 37, 38, 39, 40, 41, 42]];
// Quels avis répondent à quelle réponse du quiz.
const REPONSES = {"douleur": [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 1, 39, 45, 47, 48, 49, 50], "raide": [10, 11, 12, 13, 14, 15, 16, 17, 18, 35, 44, 46, 48], "perf": [19, 20, 21, 22, 23, 24, 25, 26, 27, 46, 47, 51], "quot": [35, 36, 37, 38, 39, 40, 41, 42, 14, 36, 43, 49], "muscu": [17, 18, 19, 20, 22, 23, 24, 46, 48, 51], "crossfit": [1, 21, 27, 47], "course": [2, 20, 49], "balle": [5, 26, 44], "autre": [18, 51, 41], "temps": [25, 33, 37, 40, 49, 50], "preuve": [6, 10, 11, 19, 24, 43, 45, 46], "mal": [1, 9, 16, 19, 29, 30, 45], "zero": [11, 15, 29, 32, 34, 42]};
const QUESTIONS = [["Qu’est-ce qui t’amène ?", [["douleur", "J’ai une douleur qui traîne"], ["raide", "Je me sens raide"], ["perf", "Je veux progresser dans mon sport"], ["quot", "Je veux me sentir mieux au quotidien"]]], ["Tu fais quoi comme sport ?", [["muscu", "Musculation"], ["crossfit", "CrossFit"], ["course", "Course à pied"], ["balle", "Padel, tennis, foot"], ["autre", "Autre chose"]]], ["Qu’est-ce qui te fait hésiter ?", [["temps", "Je n’ai pas le temps"], ["preuve", "Est-ce que ça marche vraiment ?"], ["mal", "J’ai peur de me refaire mal"], ["zero", "Je pars de zéro"]]]];
const $ = (i) => document.getElementById(i);
const el = (n, c, t) => { const e = document.createElement(n); if (c) e.className = c; if (t) e.textContent = t; return e; };
const carte = (i, pourquoi) => { const b = el('blockquote', 'avis'), f = el('footer', '', AVIS[i][1]); if (pourquoi) f.append(el('small', '', pourquoi)); b.append(el('p', '', AVIS[i][0]), f); return b; };

let theme = 0, debut = 0;
const boutons = [...$('themes').children];
const montrer = () => { const L = THEMES[theme]; boutons.forEach((b, i) => b.setAttribute('aria-pressed', i === theme)); $('cartes').replaceChildren(...[0, 1, 2].map((i) => carte(L[(debut + i) % L.length]))); };
boutons.forEach((b, i) => { b.onclick = () => { theme = i; debut = 0; montrer(); }; });
$('autres').onclick = () => { debut = (debut + 3) % THEMES[theme].length; montrer(); };

// Trois avis : le sport compte le plus, une réponse déjà servie pèse moins, jamais deux fois le même prénom.
function choisir(r) {
  const poids = [2.5, 3, 2], servi = [0, 0, 0], pris = [];
  for (let n = 0; n < 3; n++) {
    let mieux = -1, score = -1;
    AVIS.forEach((a, i) => {
      if (pris.some((p) => AVIS[p][1] === a[1])) return;
      const s = r.reduce((t, c, j) => t + (REPONSES[c].includes(i) ? poids[j] / (1 + servi[j]) : 0), 0);
      if (s > score) { score = s; mieux = i; }
    });
    pris.push(mieux); r.forEach((c, j) => { if (REPONSES[c].includes(mieux)) servi[j]++; });
  }
  return pris;
}
const quiz = $('quiz'); let r = [];
function etape() {
  const n = r.length, titre = el('h2', '', n < 3 ? QUESTIONS[n][0] : 'Ils te ressemblent.'); titre.tabIndex = -1;
  [...quiz.querySelectorAll('.avance i')].forEach((b, i) => b.classList.toggle('ok', i <= n));
  if (n < 3) {
    const c = el('div', 'choix');
    c.append(...QUESTIONS[n][1].map(([cle, texte]) => { const b = el('button', '', texte); b.type = 'button'; b.onclick = () => { r.push(cle); etape(); }; return b; }));
    $('etape').replaceChildren(titre, c);
  } else {
    const c = el('div', 'cartes'), a = el('a', 'cta', 'Faire mon bilan gratuit'), b = el('button', 'refaire', 'Refaire les questions');
    c.append(...choisir(r).map((i) => { const dit = r.map((k, j) => (REPONSES[k].includes(i) ? QUESTIONS[j][1].find((z) => z[0] === k)[1] : null)).filter(Boolean); return carte(i, dit.length ? `Tu as dit : ${dit.join(' · ')}` : ''); }));
    a.href = '/gratuit'; b.type = 'button'; b.onclick = () => { r = []; etape(); };
    $('etape').replaceChildren(titre, c, a, b);
  }
  quiz.scrollTop = 0; titre.focus({ preventScroll: true });
}
$('ouvrir').onclick = () => { r = []; quiz.showModal(); etape(); };
$('fermer').onclick = () => quiz.close();
quiz.onclick = (e) => { if (e.target === quiz) quiz.close(); };
