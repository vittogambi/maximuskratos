export type AppRole = 'USER' | 'ADMIN' | 'SUPER_ADMIN';

export function isAdminRole(role: string | null | undefined): role is 'ADMIN' | 'SUPER_ADMIN' {
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}

export function isSuperAdminRole(role: string | null | undefined): role is 'SUPER_ADMIN' {
  return role === 'SUPER_ADMIN';
}

export function shortRoleLabel(role: string | null | undefined): string {
  if (role === 'SUPER_ADMIN') return 'Superadmin';
  if (role === 'ADMIN') return 'Admin';
  return 'Miembro';
}

export function fullRoleLabel(role: string | null | undefined): string {
  if (role === 'SUPER_ADMIN') return 'Superadministrador';
  if (role === 'ADMIN') return 'Administrador';
  if (role === 'USER') return 'Miembro';
  return role ?? 'Miembro';
}
