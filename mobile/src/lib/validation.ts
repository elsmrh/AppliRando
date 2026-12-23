// Règles de validation des formulaires — alignées sur la base (profiles.username_format).

export const USERNAME_REGEX = /^[a-z0-9_.]{3,30}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(value: string): string | null {
  if (!value.trim()) return "L'adresse e-mail est requise.";
  if (!EMAIL_REGEX.test(value.trim())) return "Cette adresse e-mail n'est pas valide.";
  return null;
}

export function validatePassword(value: string): string | null {
  if (!value) return 'Le mot de passe est requis.';
  if (value.length < 8) return 'Au moins 8 caractères.';
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) return 'Mélangez lettres et chiffres.';
  return null;
}

export function validateUsername(value: string): string | null {
  if (!value) return "Le pseudo est requis.";
  if (value.length < 3) return 'Au moins 3 caractères.';
  if (!USERNAME_REGEX.test(value)) return 'Minuscules, chiffres, « _ » et « . » uniquement (30 max).';
  return null;
}

/** Traduit les erreurs GoTrue (anglais) en messages utilisateur. */
export function translateAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'E-mail ou mot de passe incorrect.';
  if (m.includes('email not confirmed')) return 'Confirmez votre e-mail avant de vous connecter (vérifiez votre boîte de réception).';
  if (m.includes('already registered') || m.includes('already been registered')) return 'Un compte existe déjà avec cette adresse e-mail.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Trop de tentatives. Réessayez dans quelques minutes.';
  if (m.includes('network') || m.includes('fetch')) return 'Connexion impossible. Vérifiez votre réseau.';
  if (m.includes('password')) return 'Mot de passe refusé : choisissez-en un plus robuste.';
  return 'Une erreur est survenue. Réessayez.';
}
