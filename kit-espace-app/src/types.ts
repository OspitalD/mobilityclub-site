// Formes des réponses de /api/kit-app-sexy/*. Le front ne recalcule rien : complétude, état des
// livraisons et échéance du bonus viennent du serveur.

export type TypeApp = 'app' | 'plateforme' | 'aucune';

export interface Inspiration { url: string; note: string | null }

export interface Dossier {
  nom: string | null;
  lien: string | null;
  type: TypeApp | null;
  pour_qui: string | null;
  couleurs: string[];
  voix: string[];
  inspirations: Inspiration[];
  ecran_matin: string | null;
}

export type EtatLivraison = 'a_venir' | 'en_preparation' | 'disponible';

export interface FichierJoint { nom: string; octets: number }

export interface Livraison {
  slug: string;
  titre: string;
  date: string;
  au_plus_tard?: boolean;
  etat: EtatLivraison;
  fichiers?: FichierJoint[];
}

// Un skill du Kit Fonctionnalités : l'URL n'existe qu'une fois la date passée ET le zip déposé.
export interface SkillVu {
  slug: string;
  titre: string;
  date: string;
  etat: EtatLivraison;
  url?: string;
}

// Acheteur de skills SANS le kit : la réponse ne porte rien du kit.
export interface MoiSkills {
  kit: false;
  email: string;
  contact: string;
  achete_le: string | null;
  skills: SkillVu[];
  skill_a_confirmer?: boolean;
}

export interface Moi {
  kit: true;
  email: string;
  // Présent seulement si cet acheteur du kit a aussi acheté des skills.
  skills?: SkillVu[];
  skill_a_confirmer?: boolean;
  rang: number | null;
  audit: boolean;
  bonus: boolean;
  source: 'paypal' | 'manuel';
  achete_le: string | null;
  contact: string;
  livraisons: Livraison[];
  dossier: { completude: number; updated_at: string | null };
  captures: { nombre: number; max: number };
  bonus_echeance: string | null;
  // Le rendu fait pour CET acheteur ; null quand il n'y a rien (la section ne s'affiche pas).
  perso: Perso | null;
}

export interface Perso {
  fichiers: FichierJoint[];
  page: { titre: string | null } | null;
}

export interface ReponseDossier {
  dossier: Dossier | null;
  rev: number;
  updated_at: string | null;
  completude: number;
}

export type ResultatEcriture =
  | { ok: true; rev: number; updated_at: string; completude: number }
  | { ok: false; conflit: true; dossier: Dossier | null; rev: number; updated_at: string; completude: number };

export interface Capture {
  id: string;
  type: 'image/png' | 'image/jpeg' | 'image/webp';
  octets: number;
  largeur: number | null;
  hauteur: number | null;
  note: string | null;
  created_at: string;
  url: string;
}

export const estSkillsSeuls = (m: Moi | MoiSkills): m is MoiSkills => m.kit === false;
