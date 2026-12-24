'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AdminKpiCard } from '@/features/admin/admin-kpi-card';
import { AdminPageHeader, AdminStatusBadge } from '@/features/admin/admin-page-header';
import {
  fetchAdminLeadsPage,
  fetchAdminMembers,
  fetchAdminStats,
  type AdminLeadItem,
  type AdminMemberListItem,
  type AdminOperationalStats,
} from '@/features/admin/admin-ops-api';
import { AppIcon } from '@/components/app-icon';
import { Badge, Button, ButtonLink } from '@/components/ui';
import { getApiBaseUrl } from '@/lib/api';
import { formatAdminDate, formatRelativeAdmin } from '@/lib/admin-format';
import { getAccessToken } from '@/lib/auth/auth-storage';
import styles from '@/features/admin/admin.module.css';
import opsStyles from '@/features/admin/admin-dossier.module.css';

type LoadState = 'loading' | 'ready' | 'error';

export default function AdminDashboardPage() {
  const [state, setState] = useState<LoadState>('loading');
  const [error, setError] = useState('');
  const [stats, setStats] = useState<AdminOperationalStats | null>(null);
  const [recentMembers, setRecentMembers] = useState<AdminMemberListItem[]>([]);
  const [recentLeads, setRecentLeads] = useState<AdminLeadItem[]>([]);
  const [apiOnline, setApiOnline] = useState(false);

  const load = useCallback(() => {
    const token = getAccessToken();
    if (!token) {
      setError('Tu sesión expiró. Vuelve a iniciar sesión.');
      setState('error');
      return;
    }
    setState('loading');
    setError('');
    const ctrl = new AbortController();

    Promise.all([
      fetchAdminStats(token, ctrl.signal),
      fetchAdminMembers(token, { page: 1, pageSize: 6, sort: 'createdAt', dir: 'desc' }, ctrl.signal),
      fetchAdminLeadsPage(token, { page: 1, pageSize: 5, sort: 'createdAt', dir: 'desc' }, ctrl.signal),
      fetch(`${getApiBaseUrl()}/health`, { signal: ctrl.signal })
        .then((r) => r.ok)
        .catch(() => false),
    ])
      .then(([statsData, membersData, leadsData, healthOk]) => {
        setStats(statsData);
        setRecentMembers(membersData.items);
        setRecentLeads(leadsData.items);
        setApiOnline(healthOk);
        setState('ready');
      })
      .catch((e) => {
        if (ctrl.signal.aborted) return;
        setError(e instanceof Error ? e.message : 'No pudimos cargar esta información.');
        setState('error');
      });

    return () => ctrl.abort();
  }, []);

  useEffect(() => {
    return load();
  }, [load]);

  if (state === 'loading') {
    return (
      <div className="admin-dashboard" aria-busy="true">
        <AdminPageHeader
          title="Resumen"
          description="Estado operativo de miembros, alertas y contactos."
        />
        <section className="admin-kpi-grid" aria-label="Cargando indicadores">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={opsStyles.skeletonCard} aria-hidden="true" />
          ))}
        </section>
      </div>
    );
  }

  if (state === 'error') {
    return (
      <div className="admin-dashboard">
        <AdminPageHeader
          title="Resumen"
          description="Estado operativo de miembros, alertas y contactos."
        />
        <div className="admin-card" role="alert">
          <div className="admin-card__header">
            <div>
              <h2 className="admin-card__title">No pudimos cargar esta información</h2>
              <p className="admin-card__subtitle">{error}</p>
            </div>
            <Button variant="secondary" onClick={() => void load()}>
              Reintentar
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const membersTotal = stats?.members.total ?? 0;
  const membersLast7d = stats?.members.last7Days ?? 0;
  const withFoundation = stats?.members.withFoundation ?? 0;
  const withActivePlans = stats?.members.withActivePlans ?? 0;
  const alertsPending = stats?.alerts.pending ?? 0;
  const leadsTotal = stats?.leads.total ?? 0;

  return (
    <div className="admin-dashboard">
      <AdminPageHeader
        title="Resumen"
        description="Estado operativo de miembros, alertas y contactos."
        actions={<AdminStatusBadge online={apiOnline} />}
      />

      <section className="admin-kpi-grid" aria-label="Indicadores operativos">
        <Link href="/admin/users" className={opsStyles.kpiLink}>
          <AdminKpiCard
            icon="users"
            label="Miembros"
            value={membersTotal}
            trend={membersLast7d}
            hint="Cuentas de miembros (excluye operadores)"
          />
        </Link>
        <Link href="/admin/users?foundation=confirmed" className={opsStyles.kpiLink}>
          <AdminKpiCard
            icon="user-check"
            label="Fundación completada"
            value={withFoundation}
            hint={`De ${membersTotal} miembros`}
          />
        </Link>
        <Link href="/admin/users?plans=active" className={opsStyles.kpiLink}>
          <AdminKpiCard
            icon="activity"
            label="Con planes activos"
            value={withActivePlans}
            hint={`De ${membersTotal} miembros`}
          />
        </Link>
        <Link href="/admin/alertas" className={opsStyles.kpiLink}>
          <AdminKpiCard
            icon="shield"
            label="Alertas registradas"
            value={alertsPending}
            hint="Avisos de seguimiento de cuestionario"
          />
        </Link>
      </section>

      <div className="admin-dashboard__layout">
        <div className="admin-dashboard__primary">
          <section className="admin-card">
            <div className="admin-card__header">
              <div>
                <h2 className="admin-card__title">Últimos miembros registrados</h2>
                <p className="admin-card__subtitle">
                  Cuentas recientes con estado de Fundación y planes activos
                </p>
              </div>
              <ButtonLink href="/admin/users" variant="ghost">
                Ver todos
                <AppIcon name="arrow-right" size={14} />
              </ButtonLink>
            </div>
            <div className="admin-table-wrap">
              <table className={`admin-table ${styles.mobileTable}`}>
                <thead>
                  <tr>
                    <th>Correo</th>
                    <th>Fundación</th>
                    <th>Planes activos</th>
                    <th>Registro</th>
                    <th>Ficha</th>
                  </tr>
                </thead>
                <tbody>
                  {recentMembers.map((member) => (
                    <tr key={member.id}>
                      <td className="admin-table__email" data-label="Correo">
                        {member.email.replace(/([.@])/g, '$1\u200b')}
                      </td>
                      <td data-label="Fundación">
                        <Badge variant={member.foundationConfirmed ? 'success' : 'muted'}>
                          {member.foundationConfirmed ? 'Completada' : 'Pendiente'}
                        </Badge>
                      </td>
                      <td className="admin-table__muted" data-label="Planes activos">
                        {member.activePlansCount}
                      </td>
                      <td className="admin-table__muted" data-label="Registro">
                        {formatAdminDate(member.createdAt)}
                      </td>
                      <td data-label="Ficha">
                        <Link className={styles.tableLink} href={`/admin/users/${member.id}/recorrido`}>
                          Ver ficha
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {recentMembers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="admin-table__empty">
                        Todavía no hay miembros registrados.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>

          <section className="admin-card">
            <div className="admin-card__header">
              <div>
                <h2 className="admin-card__title">Últimos contactos</h2>
                <p className="admin-card__subtitle">
                  {leadsTotal} contactos recibidos desde el sitio público
                </p>
              </div>
              <ButtonLink href="/admin/leads" variant="ghost">
                Ver todos
                <AppIcon name="arrow-right" size={14} />
              </ButtonLink>
            </div>
            <div className="admin-table-wrap">
              <table className={`admin-table ${styles.mobileTable}`}>
                <thead>
                  <tr>
                    <th>Contacto</th>
                    <th>Origen</th>
                    <th>Mensaje</th>
                    <th>Fecha</th>
                  </tr>
                </thead>
                <tbody>
                  {recentLeads.map((lead) => (
                    <tr key={lead.id}>
                      <td className="admin-table__primary" data-label="Contacto">
                        <span className="admin-table__name">{lead.name ?? 'Sin nombre'}</span>
                        <span className="admin-table__meta">{lead.email}</span>
                      </td>
                      <td data-label="Origen">
                        <Badge variant="muted">{lead.source ?? 'contacto'}</Badge>
                      </td>
                      <td className="admin-table__truncate" data-label="Mensaje">
                        {lead.message ?? '—'}
                      </td>
                      <td className="admin-table__muted" data-label="Fecha">
                        {formatRelativeAdmin(lead.createdAt)}
                      </td>
                    </tr>
                  ))}
                  {recentLeads.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="admin-table__empty">
                        Sin contactos registrados todavía.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <aside className="admin-dashboard__rail">
          <section className="admin-card">
            <h2 className="admin-card__title">Accesos frecuentes</h2>
            <div className={opsStyles.sectionStack} style={{ marginTop: 12 }}>
              <ButtonLink href="/admin/users?foundation=pending" variant="secondary" block>
                Miembros con Fundación pendiente
              </ButtonLink>
              <ButtonLink href="/admin/alertas" variant="secondary" block>
                Revisar alertas
              </ButtonLink>
              <ButtonLink href="/admin/planes" variant="ghost" block>
                Catálogo de membresías
              </ButtonLink>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
