// Fabrique les pages « 4 semaines » (lead magnets) à partir des fiches.
//
//   node scripts/ressources/generer.mjs            → toutes les fiches
//   node scripts/ressources/generer.mjs epaules    → une seule fiche
//
// Une fiche = scripts/ressources/fiches/<slug>.json (textes de la séance + doses de l'algo).
// Les consignes et vidéos des exercices = scripts/ressources/exercices.json (écrites une fois,
// réutilisées par toutes les séances). Sortie : ressources/<slug>.html, servie à
// /ressources/<slug>, hors index (en-tête X-Robots-Tag de netlify.toml + meta robots).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = path.dirname(fileURLToPath(import.meta.url));
const racine = path.resolve(ici, '../..');
const tete = fs.readFileSync(path.join(ici, 'modele-tete.html'), 'utf8');
const banque = JSON.parse(fs.readFileSync(path.join(ici, 'exercices.json'), 'utf8'));

const attr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const min = (s) => (s % 60 === 0 ? `${s / 60} min` : `${s} s`);

// Dose de l'algo → phrase lisible (tableau des semaines) et étiquette courte (carte exercice).
const formats = {
  PAILs_RAILs: (d) => ({
    phrase: `<b>${pluriel(d.sets, 'série')}</b> : ${min(d.stretch_hold_s)} d'étirement, pousser ${d.pails_duree_s} s, tirer ${d.rails_duree_s} s, à ${d.intensite_pct} %`,
    court: `${min(d.stretch_hold_s)} / côté`,
  }),
  RACs_capsulaires: (d) => ({
    phrase: `<b>${pluriel(d.reps * (d.sets || 1), 'répétition')}</b> de ${d.duree_contraction_s} s`,
    court: `${d.reps * (d.sets || 1)} × ${d.duree_contraction_s} s`,
  }),
  RACs_niveau_1: (d) => ({
    phrase: `<b>${pluriel(d.sets, 'série')}</b>, ${d.reps_par_sens} tours par sens, ${d.duree_rep_s} s par tour, à ${d.intensite_pct} %`,
    court: `${d.sets} × ${d.reps_par_sens} tours / sens`,
  }),
};
formats.RACs_niveau_2 = formats.RACs_niveau_1;

// Outil inconnu : phrase construite à partir des clés connues, avec un avertissement.
function formatGenerique(d, outil) {
  const morceaux = [];
  if (d.sets) morceaux.push(`<b>${pluriel(d.sets, 'série')}</b>`);
  if (d.reps) morceaux.push(pluriel(d.reps, 'répétition'));
  if (d.reps_par_sens) morceaux.push(`${d.reps_par_sens} par sens`);
  for (const [k, v] of Object.entries(d)) {
    if (k.endsWith('_s') && k !== 'repos_entre_sets_s') morceaux.push(`${min(v)}`);
  }
  if (d.intensite_pct) morceaux.push(`à ${d.intensite_pct} %`);
  console.warn(`  ⚠ outil « ${outil} » sans format dédié : phrase générique « ${morceaux.join(', ')} ». Ajoute un format dans generer.mjs.`);
  return { phrase: morceaux.join(', '), court: d.sets ? pluriel(d.sets, 'série') : '' };
}
const doser = (e) => (formats[e.outil] || ((d) => formatGenerique(d, e.outil)))(e.dose);

function page(f) {
  const erreurs = [];
  if (!f.semaines || f.semaines.length !== 4) erreurs.push('il faut exactement 4 semaines');
  const ids = f.semaines[0].exercices.map((e) => e.id);
  for (const id of ids) if (!banque[id]) erreurs.push(`exercice « ${id} » absent de exercices.json (titre, vidéo, consignes)`);
  for (const id of ids) if (banque[id]?._a_relire) erreurs.push(`exercice « ${id} » marqué _a_relire dans exercices.json : relis-le puis retire la marque`);
  for (const id of ids) if (banque[id]?.video && /youtu/.test(banque[id].video)) erreurs.push(`vidéo YouTube interdite pour « ${id} »`);
  if (erreurs.length) throw new Error(`fiche ${f.slug} :\n  - ${erreurs.join('\n  - ')}`);

  const n = ids.length;
  const repos = f.semaines[0].exercices[0].dose.repos_entre_sets_s || 30;

  const cartes = f.semaines[0].exercices.map((e, i) => {
    const x = banque[e.id];
    const src = x.video + (x.video_debut || x.video_fin ? `#t=${x.video_debut || 0}${x.video_fin ? `,${x.video_fin}` : ''}` : '');
    return `
    <div class="verre exo-carte">
      <div class="entete"><span class="titre">${i + 1}. ${x.titre}${e.fin ? ' (fin)' : ''}</span><span class="duree">${doser(e).court}</span></div>
      ${x.video ? `<div class="video"><video src="${attr(src)}" controls muted playsinline preload="metadata" aria-label="Démonstration : ${attr(x.video_label || x.titre)}"></video></div>` : ''}
      <ul class="consignes">
${x.consignes.map((c) => `        <li>${c}</li>`).join('\n')}
      </ul>
    </div>`;
  }).join('\n');

  const semaines = f.semaines.map((w, i) => `
      <div class="verre sem"><div class="entete"><span class="s jeu">S${i + 1}</span><span class="but">${w.but || ''}</span></div><ol class="exos">
${w.exercices.map((e) => `        <li><span class="quoi">${banque[e.id]?.titre || e.id}</span><span class="dos">${doser(e).phrase}</span></li>`).join('\n')}
      </ol></div>`).join('');

  const h = tete
    .replace('<head>', '<head>\n<!-- Page générée par scripts/ressources/generer.mjs depuis scripts/ressources/fiches/' + f.slug + '.json : modifier la fiche, pas cette page. -->')
    .replace('{{titre_onglet}}', attr(f.titre_onglet))
    .replace('{{description}}', attr(f.description))
    .replace('{{og_titre}}', attr(f.og_titre || f.titre_onglet))
    .replace('{{og_description}}', attr(f.og_description || f.description));

  return `${h}</head>
<body>
<div class="col">
  <div class="halo" aria-hidden="true"><i class="v"></i><i class="o"></i></div>
  <a class="tete" href="/"><img src="/assets/brand/logo-otb.png" width="28" height="28" alt="" />Mobility Club</a>

  <!-- ── Héros ── -->
  <header class="verre heros">
    <p class="sous-titre">${f.sous_titre}</p>
    <h1>${f.h1}</h1>
    <p class="chapeau">${f.chapeau}</p>
    <div class="chiffres">
      <div><b>${n}</b><span>exercices</span></div>
      <div><b>4</b><span>semaines</span></div>
      <div><b>${f.duree_max || '15 min'}</b><span>maximum</span></div>
    </div>
  </header>

  <!-- ── Le principe ── -->
  <section class="monte">
    <p class="num jeu">Le principe</p>
    <h2>La même séance. Une dose qui monte.</h2>
    <p class="corps">La mobilité, c'est un mélange de force, de contrôle et de souplesse. Elle dépend <b>avant tout du système nerveux</b>, et le système nerveux apprend par la fréquence : <b>le même signal, le plus souvent possible</b>.</p>
    <p class="corps">Donc pendant 4 semaines, tu gardes les mêmes ${n} exercices. Ce qui change chaque semaine, c'est la dose : un peu plus fort, un peu plus long. Comme la surcharge progressive en muscu.</p>
    <ol class="trois">
      <li><span class="n jeu">1</span><span class="quoi">Quand</span><span class="det">${f.quand}</span></li>
      <li><span class="n jeu">2</span><span class="quoi">Combien de fois</span><span class="det">${f.frequence}</span></li>
      <li><span class="n jeu">3</span><span class="quoi">Combien de temps</span><span class="det">${(f.duree_max || '15 min').replace(/min$/, 'minutes')} maximum. Tu passes à la semaine suivante tous les 7 jours.</span></li>
    </ol>
  </section>

  <!-- ── Les exercices ── -->
  <section class="monte">
    <p class="num jeu">Étape 1 · Les exercices</p>
    <h2>Comment faire chacun des ${n}.</h2>
    <p class="corps">Le pourcentage, c'est ton effort : <b>100 %</b>, tu pousses aussi fort que possible ; <b>40 %</b>, moins de la moitié.</p>
${cartes}
  </section>

  <!-- ── Les 4 semaines (doses de l'algo : ${f.algo?.source || 'buildSession'}, ${f.algo?.profil || ''}) ── -->
  <section class="monte">
    <p class="num jeu">Étape 2 · La progression</p>
    <h2>Semaine après semaine.</h2>
    <p class="corps">${repos} secondes de repos entre chaque série. Si une semaine te paraît trop dure, refais-la avant de passer à la suivante.</p>
    <div class="semaines">${semaines}
    </div>
    ${f.note_progression ? `<p class="corps">${f.note_progression}</p>` : ''}
  </section>

  <!-- ── Pour qui ── -->
  <section class="monte">
    <p class="num jeu or">Avant de commencer</p>
    <h2>Pas pour toi si…</h2>
    <ul class="consignes">
${f.contre_indications.map((c) => `      <li>${c}</li>`).join('\n')}
    </ul>
    <p class="legende">Ressource gratuite à visée de bien-être : elle ne remplace pas un avis médical.</p>
  </section>

  <!-- ── Partie éducative : le bilan ── -->
  <section class="monte">
    <p class="num jeu">Étape 3 · Le bilan</p>
    <h2>${f.bilan_titre}</h2>
${f.bilan.map((p) => `    <p class="corps">${p}</p>`).join('\n')}
  </section>

  <!-- ── Appel : questionnaire Eden (réponses + e-mail récoltés, mail automatique) ── -->
  <div class="verre final monte" id="final">
    <p class="eyebrow jeu">Offert</p>
    <h2>Ton bilan et l'app, gratuits.</h2>
    <p class="corps">2 minutes de questions, puis 15 minutes de bilan depuis chez toi. Tu sais enfin <b>quelle articulation te freine</b>, et si cette séance est la bonne pour toi.</p>
    <a class="os-bouton" href="${attr(f.formulaire)}" id="final-cta" data-cta="lm_${attr(f.slug)}_questionnaire">Je réponds et je reçois mon bilan</a>
    <p class="note">Gratuit, sans carte bancaire.</p>
  </div>

  <p class="signature">Dans 4 semaines, envoie-moi ton retour en DM.<br />Damien</p>

  <footer>
    <span>© 2026 Mobility Club</span>
    <span><a href="/mentions-legales">Mentions légales</a> · <a href="/confidentialite">Confidentialité</a></span>
  </footer>
</div>

<script>
(function(){
  /* Apparition au défilement */
  var cibles = document.querySelectorAll('.monte');
  if (!('IntersectionObserver' in window)) { cibles.forEach(function(e){ e.classList.add('vu'); }); return; }
  var io = new IntersectionObserver(function(es){
    es.forEach(function(e){ if (e.isIntersecting) { e.target.classList.add('vu'); io.unobserve(e.target); } });
  }, { threshold:.15 });
  cibles.forEach(function(e){ io.observe(e); });
})();
</script>
</body>
</html>
`;
}

const dossier = path.join(ici, 'fiches');
const demande = process.argv[2];
const fiches = fs.readdirSync(dossier).filter((f) => f.endsWith('.json') && (!demande || f === `${demande}.json`));
if (!fiches.length) { console.error(`Aucune fiche${demande ? ` « ${demande} »` : ''} dans ${dossier}`); process.exit(1); }
for (const nom of fiches) {
  const f = JSON.parse(fs.readFileSync(path.join(dossier, nom), 'utf8'));
  if (f.slug !== nom.replace(/\.json$/, '')) throw new Error(`${nom} : slug « ${f.slug} » différent du nom du fichier`);
  const sortie = path.join(process.env.RESSOURCES_SORTIE || path.join(racine, 'ressources'), `${f.slug}.html`);
  fs.writeFileSync(sortie, page(f));
  console.log(`✓ /ressources/${f.slug}  ←  fiches/${nom}`);
}

// Page de choix /ressources/ : un seul formulaire Eden pour tous les thèmes (le plan Eden
// limite le nombre de formulaires), dont le bouton « Mes 4 semaines » mène ici.
function choix(liste) {
  const h = tete
    .replace('<head>', '<head>\n<!-- Page générée par scripts/ressources/generer.mjs depuis scripts/ressources/fiches/*.json : modifier les fiches, pas cette page. -->')
    .replace('{{titre_onglet}}', 'Tes 4 semaines')
    .replace('{{description}}', 'Choisis ta séance : les consignes, les doses semaine par semaine, sur 4 semaines.')
    .replace('{{og_titre}}', 'Tes 4 semaines')
    .replace('{{og_description}}', 'Choisis ta séance et sa progression sur 4 semaines.');
  const cartes = liste.map((f) => `    <a class="verre exo-carte choix" href="/ressources/${attr(f.slug)}" data-cta="lm_choix_${attr(f.slug)}">
      <div class="entete"><span class="titre">${f.og_titre || f.titre_onglet}</span><span class="duree">→</span></div>
      <p class="corps">${f.sous_titre}</p>
    </a>`).join('\n');
  return `${h}</head>
<body>
<div class="col">
  <div class="halo" aria-hidden="true"><i class="v"></i><i class="o"></i></div>
  <a class="tete" href="/"><img src="/assets/brand/logo-otb.png" width="28" height="28" alt="" />Mobility Club</a>
  <header class="verre heros">
    <h1>Tes 4 semaines.</h1>
    <p class="chapeau">Choisis la séance de la vidéo que tu as vue.</p>
  </header>
  <section>
${cartes}
  </section>
  <footer>
    <span>© 2026 Mobility Club</span>
    <span><a href="/mentions-legales">Mentions légales</a> · <a href="/confidentialite">Confidentialité</a></span>
  </footer>
</div>
<style>.choix{display:block;color:inherit;text-decoration:none;margin-top:12px}</style>
</body>
</html>
`;
}
if (!demande) {
  const liste = fiches.map((nom) => JSON.parse(fs.readFileSync(path.join(dossier, nom), 'utf8')));
  fs.writeFileSync(path.join(process.env.RESSOURCES_SORTIE || path.join(racine, 'ressources'), 'index.html'), choix(liste));
  console.log('✓ /ressources/  ←  page de choix');
}
