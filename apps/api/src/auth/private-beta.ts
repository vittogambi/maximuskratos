/** Server-side private beta admission. Never read from NEXT_PUBLIC_* or client headers. */
export function isPrivateBetaEnabled(): boolean {
  const raw = process.env.MK_PRIVATE_BETA?.trim();
  if (raw === '1') return true;
  if (raw === '0') {
    const local =
      process.env.NODE_ENV !== 'production' &&
      process.env.MK_APP_ENV !== 'staging' &&
      process.env.MK_APP_ENV !== 'production';
    return !local;
  }
  if (!raw) {
    return (
      process.env.NODE_ENV === 'production' ||
      process.env.MK_APP_ENV === 'staging' ||
      process.env.MK_APP_ENV === 'production'
    );
  }
  return true;
}

export const PRIVATE_BETA_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
