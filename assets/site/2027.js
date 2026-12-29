// /2027 et /salle : les questions puis l'e-mail, une étape à la fois. Le bouton retour du téléphone revient à l'étape d'avant.
const etapes = [...document.querySelectorAll('.etape')], form = document.querySelector('.etape form[data-liste]');
const montrer = (n) => {
  etapes.forEach((e, i) => { e.hidden = i !== n; });
  scrollTo(0, 0); etapes[n].querySelector('h1,h2')?.focus({ preventScroll: true });
};
const avancer = (n) => { history.pushState({ etape: n }, ''); montrer(n); };
history.replaceState({ etape: 0 }, '');
addEventListener('popstate', (e) => { if (!form.hidden) montrer(e.state?.etape ?? 0); });
document.querySelector('[data-suite]').addEventListener('click', () => avancer(1));
document.querySelectorAll('[data-champ]').forEach((bloc) => bloc.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  form.elements[bloc.dataset.champ].value = b.value;
  bloc.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
  avancer(etapes.indexOf(bloc.closest('.etape')) + 1);
}));
