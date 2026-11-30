import { jourLisible } from '../dates.ts';
import { T } from '../textes.ts';
import type { SkillVu } from '../types.ts';
import { Apparait } from '../ui/Apparait.tsx';
import { Fleche } from '../ui/Bouton.tsx';

// Les skills achetés : « Arrive le … » jusqu'à la date, puis un bouton de téléchargement une fois le zip
// déposé. Le serveur ne donne l'URL qu'à ce moment-là (et la refuse avant, même si on la devine).
export function ListeSkills({ skills, titre = true, aConfirmer = false }: { skills: SkillVu[]; titre?: boolean; aConfirmer?: boolean }) {
  const S = T.skills;
  if (!skills.length && !aConfirmer) return null;
  return (
    <Apparait delai={0.1}>
      <section className="frise" aria-labelledby="titre-skills">
        {titre && <h2 id="titre-skills">{S.titre}</h2>}
        <div className="lignes">
          {aConfirmer && <p className="liv-etat">{S.aConfirmer}</p>}
          {skills.length > 0 && <div className="jour-groupe">
            <p className="jour it">{jourLisible(skills[0].date)}</p>
            <ul className="jour-liste">
              {skills.map((s) => (
                <li key={s.slug} className={`liv ${s.etat}`}>
                  {s.etat === 'disponible' && s.url ? (
                    <a className="liv-lien" href={s.url} download>
                      <span><span className="liv-titre">{s.titre}</span><span className="liv-etat">{S.telecharger}</span></span>
                      <span className="fleche"><Fleche /></span>
                    </a>
                  ) : (
                    <>
                      <span className="liv-titre">{s.titre}</span>
                      <span className="liv-etat">{s.etat === 'en_preparation' ? S.enPreparation : S.aVenir(jourLisible(s.date))}</span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>}
        </div>
      </section>
    </Apparait>
  );
}
