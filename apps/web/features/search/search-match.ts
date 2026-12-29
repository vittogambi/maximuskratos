import { foldSearch } from '@/lib/life/catalog';

const STOP_WORDS = new Set([
  'a', 'al', 'como', 'con', 'de', 'del', 'el', 'en', 'es', 'la', 'las', 'lo', 'los',
  'mi', 'mis', 'o', 'para', 'por', 'que', 'se', 'su', 'sus', 'tu', 'tus', 'un', 'una',
  'y', 'ya',
]);

const SYNONYMS: Record<string, string[]> = {
  agendo: ['agendar', 'programar'],
  agendar: ['programar', 'agendo'],
  programar: ['agendar'],
  registre: ['registrar', 'registro'],
  registrar: ['registro', 'anotar'],
  registro: ['registrar'],
  hice: ['registrar', 'realice'],
  reflexion: ['nota', 'diario'],
  rutina: ['habitual'],
  habitual: ['rutina'],
  prevision: ['forecast', 'proyeccion'],
  perfil: ['maestro'],
  recorrido: ['historia', 'memoria'],
  ambito: ['explorar', 'vida'],
  disenar: ['plan', 'cambio'],
  plan: ['disenar', 'cambio'],
};

export function searchTokens(query: string): string[] {
  return foldSearch(query)
    .replace(/[¿?¡!.,;:()]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
}

function haystackWords(haystack: string): string[] {
  return haystack.split(/\s+/).filter(Boolean);
}

function tokenHits(token: string, haystack: string, words: string[]): boolean {
  if (haystack.includes(token)) return true;
  const variants = [token, ...(SYNONYMS[token] ?? [])];
  return variants.some((variant) => {
    if (haystack.includes(variant)) return true;
    return words.some((word) => word.startsWith(variant) || (variant.startsWith(word) && word.length >= 4));
  });
}

export function matchesSearch(query: string, fields: Array<string | undefined>): boolean {
  const needle = foldSearch(query);
  if (!needle) return true;
  const haystack = foldSearch(fields.filter(Boolean).join(' '));
  if (haystack.includes(needle)) return true;
  const tokens = searchTokens(query);
  if (tokens.length === 0) return haystack.includes(needle);
  const words = haystackWords(haystack);
  return tokens.every((token) => tokenHits(token, haystack, words));
}

export function searchScore(query: string, title: string, terms: string[], extra: string[] = []): number {
  const needle = foldSearch(query);
  if (!needle) return 0;
  const foldedTitle = foldSearch(title);
  if (foldedTitle === needle) return 120;
  if (foldedTitle.startsWith(needle)) return 100;
  if (foldedTitle.includes(needle)) return 80;
  const tokens = searchTokens(query);
  const titleWords = haystackWords(foldedTitle);
  if (tokens.length > 0 && tokens.every((token) => tokenHits(token, foldedTitle, titleWords))) return 60;
  const foldedTerms = foldSearch(terms.join(' '));
  if (tokens.length > 0 && tokens.every((token) => tokenHits(token, foldedTerms, haystackWords(foldedTerms)))) return 40;
  const foldedExtra = foldSearch(extra.join(' '));
  if (matchesSearch(query, [title, ...terms, ...extra])) return foldedExtra.includes(needle) ? 20 : 10;
  return 0;
}
