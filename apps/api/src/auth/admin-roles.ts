export type AppRole = 'USER' | 'ADMIN' | 'SUPER_ADMIN';

export const ADMIN_ROLES = ['ADMIN', 'SUPER_ADMIN'] as const;
export const SUPER_ADMIN_ROLES = ['SUPER_ADMIN'] as const;

export function isAdminRole(role: string | null | undefined): role is 'ADMIN' | 'SUPER_ADMIN' {
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}

export function isSuperAdminRole(role: string | null | undefined): role is 'SUPER_ADMIN' {
  return role === 'SUPER_ADMIN';
}
