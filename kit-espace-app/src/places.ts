import { useEffect, useState } from 'react';

// Vrai quand les places de lancement du Kit Fonctionnalités sont épuisées (GET /api/kit-fonctionnalites/places).
// Faux d'abord et en cas de panne ou de lenteur (> 2 s) : l'espace montre alors le tarif de lancement,
// comme avant, sans clignotement.
export const usePleinPrix = (): boolean => {
  const [plein, setPlein] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    const minuteur = window.setTimeout(() => ctrl.abort(), 2000);
    fetch('/api/kit-fonctionnalites/places', { signal: ctrl.signal, headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { restantes?: unknown } | null) => {
        const n = d?.restantes;
        if (typeof n === 'number' && Number.isInteger(n) && n >= 0) setPlein(n === 0);
      })
      .catch(() => { /* garde le tarif de lancement */ })
      .finally(() => window.clearTimeout(minuteur));
    return () => { window.clearTimeout(minuteur); ctrl.abort(); };
  }, []);
  return plein;
};
