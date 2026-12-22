// Le déroulé : prénom → objections, qui s'envolent une à une → fin. Tant que le visiteur n'a rien touché, la démo se joue toute seule.
import { HISTOIRE, ACCUEIL } from './histoire.js';
import { creerBulle } from './bulle.js';
import { mesurer } from '/assets/site/site.js';
import './achat.js';
const $ = (i) => document.getElementById(i), scene = $('scene'), reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
const attente = (ms) => new Promise((ok) => setTimeout(ok, ms));
let M, ch = -1, k = 0, jeton = 0, auto = !reduit, minuteur = 0, zones = [], nom = '', tard = 0, envol = 0;
const fait = new Set(), B = creerBulle(scene, $('liste'));
const boutons = [0, 1, 2].map((i) => { const b = document.createElement('button'); b.className = 'zone'; b.hidden = true; b.innerHTML = '<i></i>'; b.onclick = () => { main(); agir(zones[i]); }; $('zones').append(b); return b; });
const placer = (proj) => { zones.forEach((z, i) => { const r = proj(z), s = boutons[i].style; s.transform = `translate(${r.x}px,${r.y}px)`; s.width = `${r.w}px`; s.height = `${r.h}px`; }); B.suivre(proj, M?.haut || 0); };

// Sans WebGL : le même parcours, à plat, avec les mêmes zones à toucher.
class Plat {
  constructor() { this.i = $('plat'); this.i.hidden = false; addEventListener('resize', () => this.suit()); this.i.onload = () => this.suit(); }
  suit() { const a = this.i.getBoundingClientRect(), s = scene.getBoundingClientRect(), q = a.width / 390; placer(this.zone = (z) => ({ x: a.left - s.left + z.x * q, y: a.top - s.top + z.y * q, w: z.w * q, h: z.h * q })); }
  async montrer(e) { this.suit(); this.i.src = `/demo/img/${e}.webp`; return true; }
  toucher() {} apres() { this.suit(); }
}
function main() { auto = false; clearTimeout(minuteur); etatLecture(); }
function etatLecture() { $('lecture').textContent = auto ? 'Mettre en pause' : 'Lecture automatique'; }
function montrerZones(z = []) { zones = z; boutons.forEach((b, i) => { b.hidden = !z[i]; if (z[i]) b.setAttribute('aria-label', z[i].nom); b.classList.toggle('discret', i > 0 || !!z[i]?.discret); }); if (z.length && M.zone) placer((r, h) => M.zone(r, h)); M.apres?.(); }
const dire = (p) => { if (p.cap) B.montrer(p, (r, h) => M.zone(r, h), p.t || []); };

async function pas(n, tr) {
  const j = ++jeton, vivant = () => j === jeton, C = HISTOIRE[ch], p = C.pas[n]; k = n; clearTimeout(minuteur); clearTimeout(tard); clearTimeout(envol); montrerZones(); if (!p.suite) B.cacher(); $('suite').hidden = true;
  document.querySelectorAll('#choix button').forEach((b, i) => b.setAttribute('aria-pressed', i === n));
  if (!(await M.montrer(p.e, tr || p.tr || 'fondu', { couleur: C.c, blocs: p.pl, face: p.face, partent: p.part, avant: p.avant }, vivant)) || !vivant()) return;
  tard = setTimeout(() => { if (vivant()) dire(p); }, reduit ? 0 : p.tard ?? (p.pl || p.face ? (p.part ? 1150 : 850) : 120));
  if (p.jusque && !reduit) envol = setTimeout(() => vivant() && B.cacher(), p.jusque * 1000);
  if (p.film) { M.film && !reduit ? await M.film(p.film, p.e, vivant) : await attente(1200); if (vivant()) pas(n + 1); return; }
  if (p.dans) { minuteur = setTimeout(() => pas(n + 1), reduit ? p.dans * 1.6 : p.dans); return; }
  montrerZones((p.t || []).map((z) => ({ ...z, discret: p.fin }))); if (p.fin) { $('suite').hidden = false; $('suite').textContent = prochaine() >= 0 ? 'Question suivante' : 'Et maintenant ?'; }
  if (p.fin && !(auto && C.choix && n + 1 < C.pas.length)) envol = setTimeout(() => envoler(ch), reduit ? 600 : p.suite ? 700 : 2300);
  if (auto) minuteur = setTimeout(avancer, p.fin ? 5400 : 4000);
}
function avancer() { const C = HISTOIRE[ch], p = C.pas[k]; if (C.choix && k + 1 < C.pas.length) return pas(k + 1); if (p.fin) return suite(); agir(p.t[0]); }
function agir(z) { if (!z) return; M.toucher(); clearTimeout(minuteur); const j = ++jeton; montrerZones(); attente(reduit ? 0 : 130).then(() => { if (j === jeton) pas(z.va ?? k + 1); }); }
const prochaine = () => { for (let i = 1; i < HISTOIRE.length; i++) { const n = (ch + i) % HISTOIRE.length; if (!fait.has(n)) return n; } return -1; };
function suite() { envoler(ch); const n = prochaine(); if (n >= 0) chapitre(n); else fin(); }
// L'objection se retourne, part en pixels, et ce qu'elle est devenue prend sa place.
const COCHE = '<svg viewBox="0 0 9 7" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="M0 3h1v1h1v1h1v1h1v-1h1v-1h1v-1h1v-1h1v-1h1v1h-1v1h-1v1h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1z"/></svg>';
function eclater(e) { if (reduit || !e.offsetWidth) return; const w = Math.min(e.scrollWidth, 330); for (let i = 0; i < 26; i++) { const p = document.createElement('i'), s = 3 + (i % 3) * 2; p.className = 'eclat'; p.style.cssText = `left:${(i / 26) * w}px;top:${6 + (i * 7) % 18}px;width:${s}px;height:${s}px;--x:${((i * 37) % 60) - 20}px;--y:${-50 - ((i * 53) % 80)}px;animation-delay:${(i * 29) % 220}ms`; e.append(p); setTimeout(() => p.remove(), 1300); } }
function devenir(e, C) { e.classList.add('vole'); eclater(e.parentElement); setTimeout(() => { e.classList.remove('vole'); if (!C) return; e.innerHTML = COCHE; e.append(C.r); e.classList.add('fait', 'arrive'); }, reduit ? 0 : 430); }
function envoler(n) { clearTimeout(envol); if (n < 0 || fait.has(n)) return; fait.add(n); const C = HISTOIRE[n]; devenir($('liste').children[n].querySelector('.q'), C); devenir($('mq').firstElementChild, C); if (!('pret' in scene.dataset)) { scene.dataset.pret = ''; document.querySelectorAll('.sortir,#dehors').forEach((b) => b.classList.add('bond')); } }
// Le choix du sport vit sous sa question sur ordinateur, au-dessus du téléphone sur mobile.
const etroit = matchMedia('(max-width:899px)');
function ranger() { (etroit.matches ? $('mreponse') : $('liste').children[Math.max(0, ch)]).append($('choix')); }
etroit.addEventListener('change', ranger);
function chapitre(n) {
  ch = n; const C = HISTOIRE[n]; scene.dataset.vue = 'demo'; scene.style.setProperty('--c', C.c); const m = document.createElement('span'); m.className = 'q entre'; if (fait.has(n)) { m.innerHTML = COCHE; m.append(C.r); m.classList.add('fait'); } else m.textContent = `« ${C.q} »`; $('mq').replaceChildren(m);
  document.querySelectorAll('#liste li').forEach((li, i) => { const on = i === n, b = li.firstElementChild; b.setAttribute('aria-current', on); if (on) { ranger(); b.parentElement.parentElement.scrollTo({ left: li.offsetLeft - 24, behavior: reduit ? 'auto' : 'smooth' }); } });
  $('choix').replaceChildren(...(C.choix || []).map((t, i) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { main(); pas(i); }; return b; }));
  pas(0, 'voile');
}
async function fin() { const j = ++jeton; clearTimeout(minuteur); clearTimeout(tard); B.cacher(); auto = false; montrerZones(); scene.dataset.vue = 'fin'; scene.style.setProperty('--c', '#3ECFA0'); $('finTitre').textContent = nom ? `Plus rien ne te retient, ${nom}.` : 'Plus rien ne te retient.'; M.montrer(ACCUEIL, 'voile', { blocs: [[28, 339, 334, 74, 12]] }, () => j === jeton); $('finTitre').focus({ preventScroll: true }); }

$('acquis').replaceChildren(...HISTOIRE.map((C) => { const li = document.createElement('li'); li.innerHTML = COCHE; li.append(C.r); return li; }));
$('liste').replaceChildren(...HISTOIRE.map((C, i) => { const li = document.createElement('li'), b = document.createElement('button'); const q = document.createElement('span'); q.className = 'q'; q.textContent = C.q; b.append(q); b.onclick = () => chapitre(i); li.append(b); return li; }));
$('suite').onclick = suite; $('lecture').onclick = () => { auto = !auto; etatLecture(); clearTimeout(minuteur); if (auto) minuteur = setTimeout(avancer, 500); };
$('rejouer').onclick = () => { auto = !reduit; etatLecture(); fait.clear(); delete scene.dataset.pret; [...$('liste').querySelectorAll('.q')].forEach((q, i) => { q.className = 'q'; q.textContent = HISTOIRE[i].q; }); chapitre(0); };
const partir = (e) => { e?.preventDefault(); document.activeElement?.blur(); chapitre(0); };
// La sortie : à tout moment de la démo, vers la page de vente du jeu (/demo/#jeu). Hors lancement, c'est elle ; pendant une offre, on change OFFRE.
const OFFRE = null; // ex. '/salle'
function versJeu() { main(); jeton++; clearTimeout(tard); clearTimeout(envol); B.cacher(); if (M) M.pause = true; scene.hidden = true; $('jeu').hidden = false; $('jeuTitre').focus({ preventScroll: true }); const but = location.hash.length > 1 && location.hash !== '#jeu' && document.getElementById(location.hash.slice(1)); if (but) but.scrollIntoView(); else scrollTo(0, 0); mesurer('offer_viewed', { door: 'jeu' }); }
function versDemo() { $('jeu').hidden = true; scene.hidden = false; scrollTo(0, 0); if (!M) return; M.pause = false; M.taille?.(); if (scene.dataset.vue === 'demo') pas(k); else if (scene.dataset.vue === 'fin') fin(); else M.montrer(ACCUEIL, 'net'); }
document.querySelectorAll('[data-jeu]').forEach((b) => { b.onclick = () => { mesurer('cta_clicked', { cta: 'demo_jeu' }); if (OFFRE) { location.href = OFFRE; return; } history.pushState(null, '', '#jeu'); versJeu(); }; });
$('retour').onclick = () => { history.pushState(null, '', location.pathname); versDemo(); };
// Les flèches du navigateur suivent. Les liens internes de la page (#prix) ne la quittent pas.
addEventListener('popstate', () => { if (!location.hash) { if (!$('jeu').hidden) versDemo(); } else if ($('jeu').hidden) versJeu(); });
let att = 0; const majNom = () => { const v = $('prenom').value.trim().replace(/\s+/g, ' '); nom = v ? v[0].toLocaleUpperCase('fr') + v.slice(1) : ''; clearTimeout(att); att = setTimeout(() => { M.nom = nom; if (ch < 0) { const j = ++jeton; M.montrer(ACCUEIL, 'net', {}, () => j === jeton); } }, 90); };
$('prenom').oninput = majNom;
new MutationObserver(() => { if (M?.taille) requestAnimationFrame(() => M.taille()); }).observe(scene, { attributeFilter: ['data-vue'] });

try { const { Moteur } = await import('./moteur.js'); await document.fonts.load('700 28px "Plus Jakarta Sans"').catch(() => {}); M = new Moteur($('gl'), $('place'), placer); }
catch (e) { console.warn('3D indisponible, démo à plat', e); $('gl').hidden = true; M = new Plat(); }
etatLecture(); if (reduit) $('lecture').hidden = true;
if (location.hash) versJeu(); // lien direct vers la page du jeu
if (scene.hidden) M.montrer(ACCUEIL, 'net'); else await M.montrer(ACCUEIL, 'net'); scene.classList.add('pret'); $('entrer').onsubmit = partir; $('entrer').querySelector('.cta').textContent = 'Essayer'; if (window.tot) partir(); // un clic donné pendant le chargement n'est pas perdu
const { image, film } = await import('./moteur.js').catch(() => ({})); if (image) for (const C of HISTOIRE) for (const p of C.pas) { await image(p.e).catch(() => {}); if (p.film && !reduit && M.film) film(p.film); } // le reste arrive pendant qu'on lit
window.demo = { M, chapitre, pas, etat: () => ({ ch, k, fait: fait.size, auto, zones: zones.length }) };
