// Bascule lancement → plein prix, lue sur GET /api/kit-fonctionnalites/places.
// Le HTML est écrit pour l'état « lancement » : si l'API est en panne, lente (> 2 s) ou répond
// autre chose qu'un entier, la page reste telle quelle (aucun clignotement, aucun prix faux).
//   [data-places]      → « N places restantes au tarif de lancement » tant qu'il en reste ;
//   [data-places-court] → « N places restantes » avec data-pre / data-post autour ;
//   [data-plein]       → à 0 place, remplace le contenu par la valeur de l'attribut ;
//   [data-plein-href]  → à 0 place, remplace le lien par le lien plein prix.
(function () {
  function appliquer(n) {
    var i, el;
    if (n > 0) {
      var txt = n + (n > 1 ? ' places restantes' : ' place restante') + ' au tarif de lancement';
      var places = document.querySelectorAll('[data-places]');
      for (i = 0; i < places.length; i++) places[i].textContent = txt;
      var court = n + (n > 1 ? ' places restantes' : ' place restante');
      var courts = document.querySelectorAll('[data-places-court]');
      for (i = 0; i < courts.length; i++) {
        el = courts[i];
        el.textContent = (el.getAttribute('data-pre') || '') + court + (el.getAttribute('data-post') || '');
      }
      return;
    }
    var pleins = document.querySelectorAll('[data-plein]');
    for (i = 0; i < pleins.length; i++) { el = pleins[i]; el.innerHTML = el.getAttribute('data-plein'); }
    var liens = document.querySelectorAll('[data-plein-href]');
    for (i = 0; i < liens.length; i++) { el = liens[i]; el.setAttribute('href', el.getAttribute('data-plein-href')); }
    document.documentElement.setAttribute('data-plein-prix', '1');
  }
  if (typeof fetch !== 'function') return;
  var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  var minuteur = setTimeout(function () { if (ctrl) ctrl.abort(); }, 2000);
  fetch('/api/kit-fonctionnalites/places', { signal: ctrl ? ctrl.signal : undefined, headers: { Accept: 'application/json' } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      clearTimeout(minuteur);
      var n = d && d.restantes;
      if (typeof n === 'number' && isFinite(n) && n >= 0 && Math.floor(n) === n) appliquer(n);
    })
    .catch(function () { clearTimeout(minuteur); });
})();
