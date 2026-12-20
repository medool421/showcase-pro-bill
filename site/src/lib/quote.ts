// The quote request: its fields, labels and validation. Shared by the form (src/components/QuoteForm.tsx) and the
// Cloudflare function that receives it (functions/api/devis.ts), so both apply the same rules.
// No imports: the function bundles this file on its own.

export type QuoteKey = 'societe' | 'type' | 'nom' | 'telephone' | 'email' | 'ville' | 'message';
export type QuoteProject = 'pool' | 'snooker';
export type ClientTypeValue = 'hotel' | 'salle' | 'cafe' | 'club' | 'autre';

export interface QuoteValues {
  societe: string; type: string; nom: string; telephone: string; email: string; ville: string;
  projets: QuoteProject[]; message: string;
  /** The spam trap: people leave it empty, robots fill it. */
  website: string;
}
export type QuoteErrors = Partial<Record<QuoteKey, string>>;

export const CLIENT_TYPES: readonly (readonly [ClientTypeValue, string])[] = [['hotel', 'Hôtel'], ['salle', 'Salle de jeux'], ['cafe', 'Café'], ['club', 'Club'], ['autre', 'Autre']];
export const PROJECTS: readonly (readonly [QuoteProject, string])[] = [['pool', 'Pool 7FT'], ['snooker', 'Snooker']];
export const QUOTE_LABELS: Record<QuoteKey, string> = { societe: 'Société ou établissement', type: 'Type d’établissement', nom: 'Nom et prénom', telephone: 'Téléphone', email: 'E-mail', ville: 'Ville', message: 'Votre message' };
export const EMPTY_QUOTE: QuoteValues = { societe: '', type: '', nom: '', telephone: '', email: '', ville: '', projets: [], message: '', website: '' };

/** Longest accepted value per field, in characters. The form enforces them with maxLength; the server refuses longer. */
export const QUOTE_MAX: Record<QuoteKey, number> = { societe: 120, type: 20, nom: 120, telephone: 30, email: 160, ville: 80, message: 3000 };

export const isClientType = (t: unknown): t is ClientTypeValue => CLIENT_TYPES.some(([k]) => k === t);
export const isProject = (p: unknown): p is QuoteProject => PROJECTS.some(([k]) => k === p);

export function validateQuote(x: QuoteValues): QuoteErrors {
  const er: QuoteErrors = {};
  if (!x.societe.trim()) er.societe = 'Indiquez le nom de votre société ou établissement.';
  if (!x.type) er.type = 'Choisissez le type d’établissement.';
  if (!x.nom.trim()) er.nom = 'Indiquez votre nom.';
  const digits = x.telephone.replace(/\D/g, '');
  if (!digits) er.telephone = 'Indiquez un numéro pour vous rappeler.';
  else if (digits.length < 9) er.telephone = 'Ce numéro semble incomplet. Exemple : 06 12 34 56 78.';
  if (x.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.email.trim())) er.email = 'Cette adresse e-mail n’est pas valide.';
  return er;
}
