const INVITE_KEY = 'mk.invite.token';
const RESET_KEY = 'mk.reset.token';

function readHashToken(): string {
  if (typeof window === 'undefined') return '';
  return window.location.hash.replace(/^#/, '').trim();
}

function takeToken(storageKey: string, queryToken: string): string {
  const token = readHashToken() || queryToken.trim() || sessionStorage.getItem(storageKey) || '';
  if (token) sessionStorage.setItem(storageKey, token);
  return token;
}

export function takeInviteToken(queryToken: string): string {
  return takeToken(INVITE_KEY, queryToken);
}

export function clearInviteToken() {
  sessionStorage.removeItem(INVITE_KEY);
}

export function takeResetToken(queryToken: string): string {
  return takeToken(RESET_KEY, queryToken);
}

export function clearResetToken() {
  sessionStorage.removeItem(RESET_KEY);
}

export function stripInviteTokenFromUrl() {
  window.history.replaceState(null, '', '/invitar');
}

export function stripRegisterTokenFromUrl() {
  const params = new URLSearchParams(window.location.search);
  params.delete('token');
  params.delete('invite');
  const search = params.toString();
  window.history.replaceState(null, '', search ? `/register?${search}` : '/register');
}

export function stripResetTokenFromUrl() {
  window.history.replaceState(null, '', '/reset-password');
}
