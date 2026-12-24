'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { AdminFilterChip, AdminToolbar } from '@/features/admin/admin-toolbar';
import { AdminPageHeader } from '@/features/admin/admin-page-header';
import styles from '@/features/admin/admin.module.css';
import { Badge } from '@/components/ui/badge';
import { apiAdminUsers, type AdminUser } from '@/lib/api';
import { formatAdminDate, formatOnboarding } from '@/lib/admin-format';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { isAdminRole, shortRoleLabel } from '@/lib/auth/roles';

type RoleFilter = 'ALL' | 'SUPER_ADMIN' | 'ADMIN' | 'USER';

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    apiAdminUsers(token)
      .then(setUsers)
      .catch((e) => setError(e instanceof Error ? e.message : 'Error'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        u.onboardingStep.toLowerCase().includes(q) ||
        (u.subscriptionStatus ?? '').toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter]);

  if (loading) {
    return (
      <div className="admin-loading">
        <span className="auth-spinner" aria-hidden />
        <p>Cargando usuarios…</p>
      </div>
    );
  }

  return (
    <div>
      <AdminPageHeader
        title="Usuarios"
        description="Cuentas registradas con rol, onboarding y estado de suscripción."
      />

      {error ? <p className="admin-alert admin-alert--error">{error}</p> : null}

      <section className="admin-card">
        <div className="admin-card__header">
          <div>
            <h2 className="admin-card__title">{filtered.length} de {users.length}</h2>
            <p className="admin-card__subtitle">Resultados según búsqueda y filtros</p>
          </div>
        </div>

        <AdminToolbar
          search={search}
          onSearchChange={setSearch}
          placeholder="Buscar por correo, plan u onboarding…"
        >
          <div className={styles.chips} role="group" aria-label="Filtrar por rol">
            {(['ALL', 'SUPER_ADMIN', 'ADMIN', 'USER'] as const).map((role) => (
              <AdminFilterChip
                key={role}
                label={role === 'ALL' ? 'Todos' : shortRoleLabel(role)}
                active={roleFilter === role}
                onClick={() => setRoleFilter(role)}
              />
            ))}
          </div>
        </AdminToolbar>

        <div className="admin-table-wrap">
          <table className={`admin-table admin-table--wide ${styles.mobileTable}`}>
            <thead>
              <tr>
                <th>Correo</th>
                <th>Rol</th>
                <th>Onboarding</th>
                <th>Suscripción</th>
                <th>Trial hasta</th>
                <th>Registro</th>
                <th>Recorrido</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={u.id}>
                  <td className="admin-table__email" data-label="Correo">{u.email.replace(/([.@])/g, '$1\u200b')}</td>
                  <td data-label="Rol">
                    <Badge variant={isAdminRole(u.role) ? 'admin' : 'user'}>{shortRoleLabel(u.role)}</Badge>
                  </td>
                  <td data-label="Onboarding">
                    <Badge variant="muted">{formatOnboarding(u.onboardingStep)}</Badge>
                  </td>
                  <td className="admin-table__muted" data-label="Suscripción">{u.subscriptionStatus ?? '—'}</td>
                  <td className="admin-table__muted" data-label="Trial hasta">{formatAdminDate(u.trialEnd)}</td>
                  <td className="admin-table__muted" data-label="Registro">{formatAdminDate(u.createdAt)}</td>
                  <td data-label="Recorrido"><Link className={styles.tableLink} href={`/admin/users/${u.id}/recorrido`}>Ver recorrido</Link></td>
                </tr>
              ))}
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="admin-table__empty">
                    {users.length === 0
                      ? 'Sin usuarios registrados'
                      : 'Ningún usuario coincide con la búsqueda'}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
