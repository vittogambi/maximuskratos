'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { AdminPageHeader } from '@/features/admin/admin-page-header';
import {
  fetchAdminSystem,
  type AdminSystemView,
  type SystemStateCode,
} from '@/features/admin/admin-ops-api';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { Badge, Button } from '@/components/ui';
import { formatAdminDateTime, formatRelativeAdmin } from '@/lib/admin-format';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { isSuperAdminRole } from '@/lib/auth/roles';
import opsStyles from '@/features/admin/admin-dossier.module.css';

const STATE_LABEL: Record<SystemStateCode, string> = {
  OPERATIVO: 'Operativo',
  DEGRADADO: 'Degradado',
  NO_DISPONIBLE: 'No disponible',
  SIN_CONFIGURAR: 'Sin configurar',
  DESHABILITADO: 'Deshabilitado',
  SIN_INFORMACION: 'Sin información',
};

function badgeVariant(state: SystemStateCode): 'success' | 'admin' | 'muted' {
  if (state === 'OPERATIVO') return 'success';
  if (state === 'DEGRADADO' || state === 'NO_DISPONIBLE') return 'admin';
  return 'muted';
}

function environmentLabel(value: string): string {
  if (value === 'development') return 'Desarrollo';
  if (value === 'production') return 'Producción';
  if (value === 'staging') return 'Pruebas';
  if (value === 'test') return 'Pruebas';
  return value;
}

function workerStatusLabel(status: string): string {
  if (status === 'OK') return 'En marcha';
  if (status === 'DEGRADED') return 'Con fallos recientes';
  if (status === 'ERROR') return 'Con error';
  if (status === 'DESHABILITADO') return 'Apagado';
  if (status === 'SIN_EJECUCION' || status === 'NOT_YET_RUN') return 'Sin ejecución todavía';
  return 'Sin información';
}

export default function AdminSistemaPage() {
  const { user } = useAuthSession();
  const isSuper = isSuperAdminRole(user?.role);

  const [data, setData] = useState<AdminSystemView | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);

  const load = useCallback(
    (isManual = false) => {
      if (!isSuper) return;
      const token = getAccessToken();
      if (!token) return;
      if (isManual) setRefreshing(true);
      else setLoading(true);
      setError('');

      fetchAdminSystem(token)
        .then((res) => {
          setData(res);
          setStale(false);
          setLoading(false);
          setRefreshing(false);
        })
        .catch((e) => {
          const msg = e instanceof Error ? e.message : 'No pudimos consultar el estado del sistema.';
          setError(msg);
          if (data) setStale(true);
          setLoading(false);
          setRefreshing(false);
        });
    },
    [isSuper, data],
  );

  useEffect(() => {
    if (!isSuper) return;
    const token = getAccessToken();
    if (!token) return;
    let cancelled = false;
    setLoading(true);
    fetchAdminSystem(token)
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setStale(false);
          setLoading(false);
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'No pudimos consultar el estado del sistema.');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isSuper]);

  if (!isSuper) {
    return (
      <div>
        <AdminPageHeader title="Sistema" />
        <div className="admin-card" role="alert">
          <div className="admin-card__header">
            <div>
              <h2 className="admin-card__title">Acceso restringido</h2>
              <p className="admin-card__subtitle">
                El estado técnico del sistema está reservado a Superadministración.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const workerService = data?.services.find((svc) => svc.id === 'worker');

  return (
    <div className={opsStyles.sectionStack}>
      <AdminPageHeader
        title="Sistema"
        description={
          data
            ? `Vista de solo lectura. Última actualización: ${formatAdminDateTime(data.checkedAt)}`
            : 'Estado técnico de solo lectura.'
        }
        actions={
          <Button
            variant="secondary"
            onClick={() => load(true)}
            loading={refreshing}
            loadingLabel="Actualizando…"
          >
            <RefreshCw size={15} aria-hidden="true" />
            Actualizar
          </Button>
        }
      />

      {stale && error ? (
        <div role="alert" className={`${opsStyles.statusBox} ${opsStyles.statusWarn}`}>
          Mostrando el último estado conocido (datos posiblemente desactualizados): {error}
        </div>
      ) : error && !data ? (
        <div className="admin-card" role="alert">
          <div className="admin-card__header">
            <div>
              <h2 className="admin-card__title">No pudimos consultar el sistema</h2>
              <p className="admin-card__subtitle">{error}</p>
            </div>
            <Button variant="secondary" onClick={() => load(true)}>
              Reintentar
            </Button>
          </div>
        </div>
      ) : null}

      {loading && !data ? (
        <div className={opsStyles.summaryGrid} aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className={opsStyles.skeletonCard} aria-hidden="true" />
          ))}
        </div>
      ) : data ? (
        <>
          <section className="admin-card">
            <div className="admin-card__header">
              <h2 className="admin-card__title">Servicios principales</h2>
            </div>
            <div className={`${opsStyles.cardBody} ${opsStyles.summaryGrid}`}>
              {data.services.map((svc) => (
                <div key={svc.id} className={opsStyles.statBox}>
                  <div className={opsStyles.listItemTop}>
                    <p className={opsStyles.statLabel}>{svc.label}</p>
                    <Badge variant={badgeVariant(svc.state)}>{STATE_LABEL[svc.state]}</Badge>
                  </div>
                  {svc.id === 'worker' && data.worker.lastRunAt ? (
                    <p className={opsStyles.statSub}>
                      <time dateTime={data.worker.lastRunAt} title={formatAdminDateTime(data.worker.lastRunAt)}>
                        Última actividad {formatRelativeAdmin(data.worker.lastRunAt)}
                      </time>
                      {` · ${workerStatusLabel(data.worker.status)}`}
                    </p>
                  ) : (
                    <p className={opsStyles.statSub}>{svc.detail}</p>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="admin-card">
            <div className="admin-card__header">
              <h2 className="admin-card__title">Colas y versión</h2>
            </div>
            <div className={`${opsStyles.cardBody} ${opsStyles.summaryGrid}`}>
              <div className={opsStyles.statBox}>
                <p className={opsStyles.statLabel}>Avisos pendientes</p>
                <p className={opsStyles.statValue}>{data.queues.pendingNotifications}</p>
                <p className={opsStyles.statSub}>Esperan procesamiento interno.</p>
              </div>
              <div className={opsStyles.statBox}>
                <p className={opsStyles.statLabel}>Avisos fallidos</p>
                <p className={opsStyles.statValue}>{data.queues.failedNotifications}</p>
                <p className={opsStyles.statSub}>No se pudieron completar.</p>
              </div>
              <div className={opsStyles.statBox}>
                <p className={opsStyles.statLabel}>Versión en ejecución</p>
                <p className={opsStyles.statValue}>{data.build.commit}</p>
                <p className={opsStyles.statSub}>
                  {environmentLabel(data.build.environment)}
                  {data.build.dirty ? ' · Con cambios locales' : ' · Sin cambios locales'}
                </p>
              </div>
              <div className={opsStyles.statBox}>
                <p className={opsStyles.statLabel}>Reloj operativo</p>
                <p className={opsStyles.statValue}>{data.clock.civilToday}</p>
                <p className={opsStyles.statSub}>{data.clock.mode}</p>
              </div>
            </div>
          </section>

          <section className="admin-card">
            <div className="admin-card__header">
              <h2 className="admin-card__title">Configuración e integraciones</h2>
            </div>
            <div className={opsStyles.cardBody}>
              <ul className={opsStyles.listClean}>
                {data.integrations.map((item) => (
                  <li key={item.id} className={opsStyles.listItem}>
                    <div className={opsStyles.listItemTop}>
                      <strong>{item.label}</strong>
                      <Badge variant={badgeVariant(item.state)}>{STATE_LABEL[item.state]}</Badge>
                    </div>
                    <p className={opsStyles.noteMeta}>{item.detail}</p>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="admin-card">
            <div className="admin-card__header">
              <h2 className="admin-card__title">Detalles técnicos</h2>
            </div>
            <div className={opsStyles.cardBody}>
              <details className={opsStyles.techDetails}>
                <summary>Ver lista técnica permitida</summary>
                <dl className={opsStyles.techList}>
                  {(data.technical ?? []).map((row) => (
                    <div key={row.label} className={opsStyles.techRow}>
                      <dt>{row.label}</dt>
                      <dd>{row.value || 'Sin dato'}</dd>
                    </div>
                  ))}
                </dl>
              </details>
              {workerService ? (
                <p className={opsStyles.statSub} style={{ marginTop: 12 }}>
                  Webhooks pendientes: {data.queues.pendingWebhooks}
                </p>
              ) : null}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
