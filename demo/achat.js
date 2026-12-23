// Le paiement : même serveur que /jeu et /illimite (netlify/functions/jeu-cle.js). Le prix est décidé là-bas, jamais ici.
import { mesurer } from '/assets/site/site.js';
const accord = document.getElementById('accord'), souci = document.querySelector('.souci');
const dire = (t) => { souci.textContent = t; souci.hidden = !t; };
let occupe = false;
accord.onchange = () => dire('');
document.querySelectorAll('[data-acheter]').forEach((b) => {
  const texte = b.textContent;
  b.onclick = async () => {
    if (occupe) return;
    if (!accord.checked) { dire('Coche la case juste au-dessus pour continuer.'); accord.focus(); return; }
    occupe = true; b.disabled = true; b.textContent = 'Redirection vers PayPal…'; dire('');
    mesurer('checkout_started', { plan: b.dataset.acheter === 'acheter' ? 'jeu' : 'illimite' });
    try {
      const r = await fetch('/.netlify/functions/jeu-cle', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: b.dataset.acheter, renonciation: true }) });
      const d = await r.json().catch(() => ({}));
      if (r.status !== 201 || !d.approve_url) throw new Error(d.error || r.status);
      location.href = d.approve_url;
    } catch { dire('PayPal ne répond pas. Réessaie dans une minute.'); occupe = false; b.disabled = false; b.textContent = texte; }
  };
});
// Retour arrière depuis PayPal : la page revient telle quelle, le bouton doit resservir.
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
