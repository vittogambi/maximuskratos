'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { AdminEmailCell, humanizeLeadSource } from '@/features/admin/admin-email-cell';
import { AdminKpiCard } from '@/features/admin/admin-kpi-card';
import { AdminPageHeader } from '@/features/admin/admin-page-header';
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
import { formatAdminDate, formatRelativeAdmin } from '@/lib/admin-format';
import { getAccessToken } from '@/lib/auth/auth-storage';
import styles from '@/features/admin/admin.module.css';
import opsStyles from '@/features/admin/admin-dossier.module.css';

type LoadState = 'loading' | 'ready' | 'error';

function pctLabel(numerator: number, denominator: number): string {
  if (denominator <= 0) return 'Sin miembros aún';
  const pct = Math.round((numerator / denominator) * 100);
  return `${pct}% de ${denominator}`;
}

export default function AdminDashboardPage() {
  const [state, setState] = useState<LoadState>('loading');
  const [error, setError] = useState('');
  const [stats, setStats] = useState<AdminOperationalStats | null>(null);
  const [recentMembers, setRecentMembers] = useState<AdminMemberListItem[]>([]);
  const [recentLeads, setRecentLeads] = useState<AdminLeadItem[]>([]);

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
    ])
      .then(([statsData, membersData, leadsData]) => {
        setStats(statsData);
        setRecentMembers(membersData.items);
        setRecentLeads(leadsData.items);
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
        <AdminPageHeader title="Resumen" />
        <section className={opsStyles.kpiGrid} aria-label="Cargando indicadores">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={opsStyles.skeletonCard} style={{ height: 122 }} aria-hidden="true" />
          ))}
        </section>
      </div>
    );
  }

  if (state === 'error') {
    return (
      <div className="admin-dashboard">
        <AdminPageHeader title="Resumen" />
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
  const pendingFoundation = Math.max(0, membersTotal - withFoundation);
  const withActivePlans = stats?.members.withActivePlans ?? 0;
  const alertsTotal = stats?.alerts.pending ?? 0;
  const leadsTotal = stats?.leads.total ?? 0;

  return (
    <div className="admin-dashboard">
      <AdminPageHeader title="Resumen" />

      <section className={opsStyles.kpiGrid} aria-label="Indicadores operativos">
        <Link href="/admin/users" className={opsStyles.kpiLink}>
          <AdminKpiCard
            icon="users"
            label="Miembros"
            value={membersTotal}
            trend={membersLast7d}
            context={membersLast7d === 0 ? 'Sin altas en 7 días' : undefined}
            tone="neutral"
          />
        </Link>
        <Link href="/admin/users?foundation=confirmed" className={opsStyles.kpiLink}>
          <AdminKpiCard
            icon="user-check"
            label="Fundación completada"
            value={withFoundation}
            context={pctLabel(withFoundation, membersTotal)}
            tone="success"
          />
        </Link>
        <Link href="/admin/users?plans=active" className={opsStyles.kpiLink}>
          <AdminKpiCard
            icon="activity"
            label="Con planes activos"
            value={withActivePlans}
            context={pctLabel(withActivePlans, membersTotal)}
            tone="gold"
          />
        </Link>
        <Link href="/admin/alertas" className={opsStyles.kpiLink}>
          <AdminKpiCard
            icon="shield"
            label="Alertas registradas"
            value={alertsTotal}
            context={alertsTotal === 0 ? 'Sin alertas' : 'Seguimiento de cuestionario'}
            tone={alertsTotal > 0 ? 'alert' : 'neutral'}
          />
        </Link>
      </section>

      <div className="admin-dashboard__layout">
        <div className="admin-dashboard__primary">
          <section className="admin-card">
            <div className="admin-card__header">
              <div>
                <h2 className="admin-card__title">Últimos miembros</h2>
              </div>
              <ButtonLink href="/admin/users" variant="ghost">
                Ver todos
                <AppIcon name="arrow-right" size={14} />
              </ButtonLink>
            </div>
            <div className="admin-table-wrap">
              <table className={`admin-table ${styles.mobileTable} ${opsStyles.membersTable}`}>
                <thead>
                  <tr>
                    <th>Miembro</th>
                    <th>Fundación</th>
                    <th>Planes</th>
                    <th>Registro</th>
                    <th>Ficha</th>
                  </tr>
                </thead>
                <tbody>
                  {recentMembers.map((member) => (
                    <tr key={member.id}>
                      <td data-label="Miembro">
                        <AdminEmailCell email={member.email} />
                      </td>
                      <td data-label="Fundación">
                        <Badge variant={member.foundationConfirmed ? 'success' : 'muted'}>
                          {member.foundationConfirmed ? 'Completada' : 'Pendiente'}
                        </Badge>
                      </td>
                      <td className="admin-table__muted" data-label="Planes">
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
                  {leadsTotal === 1
                    ? '1 contacto recibido'
                    : `${leadsTotal} contactos recibidos`}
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
                      <td data-label="Contacto">
                        <AdminEmailCell email={lead.email} name={lead.name} />
                      </td>
                      <td data-label="Origen">
                        <Badge variant="muted">{humanizeLeadSource(lead.source)}</Badge>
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
            <div className="admin-card__header">
              <h2 className="admin-card__title">Accesos rápidos</h2>
            </div>
            <div className={opsStyles.quickList}>
              <Link href="/admin/users?foundation=pending" className={opsStyles.quickRow}>
                <span className={opsStyles.quickLeft}>
                  <AppIcon name="users" size={16} />
                  <span>Fundación pendiente</span>
                </span>
                <span className={opsStyles.quickRight}>
                  <span>{pendingFoundation}</span>
                  <ChevronRight size={15} aria-hidden="true" />
                </span>
              </Link>
              <Link href="/admin/alertas" className={opsStyles.quickRow}>
                <span className={opsStyles.quickLeft}>
                  <AppIcon name="shield" size={16} />
                  <span>Revisar alertas</span>
                </span>
                <span className={opsStyles.quickRight}>
                  <span>{alertsTotal}</span>
                  <ChevronRight size={15} aria-hidden="true" />
                </span>
              </Link>
              <Link href="/admin/leads" className={opsStyles.quickRow}>
                <span className={opsStyles.quickLeft}>
                  <AppIcon name="mail" size={16} />
                  <span>Contactos</span>
                </span>
                <span className={opsStyles.quickRight}>
                  <span>{leadsTotal}</span>
                  <ChevronRight size={15} aria-hidden="true" />
                </span>
              </Link>
              <Link href="/admin/planes" className={opsStyles.quickRow}>
                <span className={opsStyles.quickLeft}>
                  <AppIcon name="layout-grid" size={16} />
                  <span>Catálogo de membresías</span>
                </span>
                <span className={opsStyles.quickRight}>
                  <ChevronRight size={15} aria-hidden="true" />
                </span>
              </Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
