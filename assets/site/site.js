// Commun à toutes les pages du site : mesure anonyme et champs mail.
const MESURE = '/.netlify/functions/track-site-event';
const visiteur = () => { try { let v = localStorage.getItem('mc_vid'); if (!v) { v = (Math.random().toString(36).slice(2) + '00000000').slice(0, 12); localStorage.setItem('mc_vid', v); } return v; } catch { return null; } };
// D'où vient le visiteur : /bio renvoie vers /?de=bio. Liste fermée, gardée le temps de l'onglet, puis retirée de l'adresse
// pour qu'un lien recopié ne compte pas comme un clic de la bio.
const SOURCES = ['bio'];
const source = (() => {
  try {
    const u = new URL(location.href), de = u.searchParams.get('de');
    if (u.searchParams.has('de')) { u.searchParams.delete('de'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); }
    if (SOURCES.includes(de)) { try { sessionStorage.setItem('mc_source', de); } catch { /* onglet privé */ } return de; }
    const garde = sessionStorage.getItem('mc_source'); return SOURCES.includes(garde) ? garde : null;
  } catch { return null; }
})();
export function mesurer(event, props = {}) {
  try {
    const corps = JSON.stringify({ event, vid: visiteur(), props: { lang: 'fr', path: location.pathname, ...(source && { source }), ...props } });
    if (!navigator.sendBeacon?.(MESURE, new Blob([corps], { type: 'application/json' }))) fetch(MESURE, { method: 'POST', body: corps, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {});
  } catch { /* la mesure n'empêche jamais rien */ }
}
if (['localhost', '127.0.0.1'].includes(location.hostname) === false) {
  mesurer('page_view');
  // Compteur de visites du jour (console de pilotage), une fois par jour et par navigateur.
  try { const k = `mcv_site_${new Date().toISOString().slice(0, 10)}`; if (!localStorage.getItem(k)) { localStorage.setItem(k, '1'); fetch('https://dashboardmobilityclub.netlify.app/.netlify/functions/traffic-beacon?site=site', { method: 'POST', keepalive: true, cache: 'no-store', mode: 'no-cors' }).catch(() => {}); } } catch { /* idem */ }
}
document.querySelectorAll('[data-porte]').forEach((a) => a.addEventListener('click', () => mesurer('door_clicked', { door: a.dataset.porte })));

// Départs vers l'app (délégué : couvre aussi les liens affichés après l'inscription).
document.addEventListener('click', (e) => { if (e.target.closest?.('a[href^="https://app.mobilityclub.co"]')) mesurer('cta_clicked', { cta: 'app' }); });

document.querySelectorAll('form[data-liste]').forEach((f) => {
  const bouton = f.querySelector('.cta'), erreur = f.querySelector('.erreur'), merci = document.getElementById(f.dataset.merci), texte = bouton.textContent;
  let occupe = false;
  f.addEventListener('submit', async (e) => {
    e.preventDefault(); if (occupe) return;
    occupe = true; bouton.disabled = true; bouton.textContent = 'Une seconde…'; erreur.hidden = true;
    try {
      const r = await fetch('/api/liste-mail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: f.elements.email.value, source: f.dataset.liste, site: f.elements.site.value }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || r.status);
      mesurer('email_saved', { door: f.dataset.liste });
      merci.querySelectorAll('[data-si-mail]').forEach((p) => { p.hidden = !d.mail; });
      f.hidden = true; merci.hidden = false; merci.querySelector('h3').focus({ preventScroll: true });
    } catch (x) {
      erreur.textContent = x.message === 'email_invalide' ? 'Il y a une faute dans ton e-mail. Vérifie et réessaie.' : 'Ça n’est pas passé. Réessaie dans une minute.';
      erreur.hidden = false;
    } finally { occupe = false; bouton.disabled = false; bouton.textContent = texte; }
  });
});

// Le coffret s'ouvre une fois, quand il arrive à l'écran. Sans animation demandée : il est déjà ouvert.
const coffret = document.getElementById('coffret');
if (coffret) {
  const { ferme, ouvre, fini } = coffret.dataset;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) coffret.src = fini;
  else {
    coffret.src = ferme;
    const pres = new IntersectionObserver((r) => { if (r.some((x) => x.isIntersecting)) { pres.disconnect(); new Image().src = ouvre; } }, { rootMargin: '700px' });
    const vu = new IntersectionObserver((r) => { if (r.some((x) => x.isIntersecting)) { vu.disconnect(); coffret.src = ouvre; } }, { threshold: 0.45 });
    pres.observe(coffret); vu.observe(coffret);
  }
}
