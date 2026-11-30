import { useEffect } from 'react';
import { deconnecter } from '../api.ts';
import { effacerDonneesAppareil } from '../stockage.ts';
import { T } from '../textes.ts';
import type { MoiSkills } from '../types.ts';
import { Apparait } from '../ui/Apparait.tsx';
import { Page } from '../ui/Page.tsx';
import { Verre } from '../ui/Verre.tsx';
import { ListeSkills } from './ListeSkills.tsx';

// L'espace d'un acheteur de skills SANS le kit : ses skills, rien d'autre. Aucun appel aux routes du kit.
export function EspaceSkills({ moi, majMoi }: { moi: MoiSkills; majMoi: () => Promise<void> }) {
  const S = T.skills;
  useEffect(() => { void majMoi(); }, [majMoi]);

  const deco = async () => {
    try { await deconnecter(); } catch { /* le cookie sera refusé de toute façon à la prochaine requête */ }
    effacerDonneesAppareil(moi.email);
    window.location.reload();
  };

  return (
    <Page marque={T.marqueSkills}>
      <div className="accueil">
        <Apparait className="accueil-hero">
          <Verre halo>
            <div className="hero">
              <h1 className="hero-titre grand">{S.titre}</h1>
              <p className="chapo">{S.chapo}</p>
            </div>
          </Verre>
        </Apparait>
        <div className="accueil-suite">
          <ListeSkills skills={moi.skills} titre={false} aConfirmer={Boolean(moi.skill_a_confirmer)} />
        </div>
      </div>
      <p className="pied">{S.garantie}</p>
      <button type="button" className="lien" onClick={() => void deco()}>{T.accueil.deconnexion}</button>
    </Page>
  );
}
