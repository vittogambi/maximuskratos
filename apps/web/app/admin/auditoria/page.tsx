'use client';

import { useEffect, useRef, useState } from 'react';
import { AdminPageHeader } from '@/features/admin/admin-page-header';
import {
  fetchAdminAuditLogs,
  type AdminAuditLogItem,
  type AdminAuditLogsPage,
} from '@/features/admin/admin-ops-api';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { Badge, BottomSheet, Button, SelectField, TextField } from '@/components/ui';
import { formatAdminDateTime } from '@/lib/admin-format';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { isSuperAdminRole } from '@/lib/auth/roles';
import styles from '@/features/admin/admin.module.css';
import opsStyles from '@/features/admin/admin-dossier.module.css';

const ACTION_OPTIONS = [
  { value: 'ALL', label: 'Todas las acciones' },
  { value: 'role_change', label: 'Cambios de rol' },
  { value: 'role_bootstrap', label: 'Bootstrap Superadmin' },
  { value: 'member_overview', label: 'Consulta de resumen' },
  { value: 'member_life', label: 'Consulta de rutina y semana' },
  { value: 'member_plans', label: 'Consulta de planes' },
  { value: 'member_note_create', label: 'Nota interna creada' },
  { value: 'member_password_reset', label: 'Recuperación de acceso' },
  { value: 'catalog_plan_create', label: 'Plan creado en catálogo' },
  { value: 'catalog_plan_update', label: 'Catálogo actualizado' },
  { value: 'billing_settings_update', label: 'Período de prueba actualizado' },
  { value: 'beta_invitation', label: 'Acceso beta' },
];

export default function AdminAuditoriaPage() {
  const { user } = useAuthSession();
  const isSuper = isSuperAdminRole(user?.role);

  const [actor, setActor] = useState('');
  const [target, setTarget] = useState('');
  const [resource, setResource] = useState('ALL');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminAuditLogsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const [selected, setSelected] = useState<AdminAuditLogItem | null>(null);
  const reqGen = useRef(0);

  useEffect(() => {
    if (!isSuper) return;
    const token = getAccessToken();
    if (!token) return;
    const gen = ++reqGen.current;
    const ctrl = new AbortController();
    setLoading(true);
    setError('');

    const t = window.setTimeout(() => {
      fetchAdminAuditLogs(
        token,
        { actor, target, resource, from, to, page, pageSize: 25 },
        ctrl.signal,
      )
        .then((res) => {
          if (gen !== reqGen.current) return;
          setData(res);
          setLoading(false);
        })
        .catch((e) => {
          if (ctrl.signal.aborted || gen !== reqGen.current) return;
          setError(e instanceof Error ? e.message : 'No pudimos cargar la auditoría.');
          setLoading(false);
        });
    }, 200);

    return () => {
      window.clearTimeout(t);
      ctrl.abort();
    };
  }, [isSuper, actor, target, resource, from, to, page, tick]);

  if (!isSuper) {
    return (
      <div>
        <AdminPageHeader title="Auditoría" />
        <div className="admin-card" role="alert">
          <div className="admin-card__header">
            <div>
              <h2 className="admin-card__title">Acceso restringido</h2>
              <p className="admin-card__subtitle">
                El historial global de auditoría está reservado a Superadministración.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;

  return (
    <div className={opsStyles.sectionStack}>
      <AdminPageHeader
        title="Auditoría"
        description={
          data?.coverageNote ??
          'Registro de solo lectura de lecturas y acciones administrativas confirmadas.'
        }
      />

      <section className="admin-card">
        <div className="admin-card__header">
          <div>
            <h2 className="admin-card__title">
              {loading && !data ? 'Cargando registros…' : `${total} ${total === 1 ? 'registro' : 'registros'}`}
            </h2>
          </div>
          {(actor || target || resource !== 'ALL' || from || to) ? (
            <Button
              variant="ghost"
              onClick={() => {
                setActor('');
                setTarget('');
                setResource('ALL');
                setFrom('');
                setTo('');
                setPage(1);
              }}
            >
              Limpiar filtros
            </Button>
          ) : null}
        </div>

        <div style={{ padding: '0 20px 16px' }} className={styles.fieldGrid}>
          <TextField
            id="audit-actor"
            label="Operador"
            placeholder="Correo del operador"
            value={actor}
            onChange={(e) => {
              setActor(e.target.value);
              setPage(1);
            }}
          />
          <TextField
            id="audit-target"
            label="Cuenta objetivo"
            placeholder="Correo del miembro"
            value={target}
            onChange={(e) => {
              setTarget(e.target.value);
              setPage(1);
            }}
          />
          <SelectField
            id="audit-resource"
            label="Acción"
            value={resource}
            onChange={(e) => {
              setResource(e.target.value);
              setPage(1);
            }}
          >
            {ACTION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </SelectField>
          <TextField
            id="audit-from"
            label="Desde"
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
          />
          <TextField
            id="audit-to"
            label="Hasta"
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
          />
        </div>

        {error ? (
          <div className={opsStyles.pager} role="alert">
            <p className="admin-alert admin-alert--error" style={{ margin: 0 }}>
              {error}
            </p>
            <Button variant="secondary" onClick={() => setTick((t) => t + 1)}>
              Reintentar
            </Button>
          </div>
        ) : (
          <>
            <div className="admin-table-wrap" aria-busy={loading}>
              <table className={`admin-table admin-table--wide ${styles.mobileTable}`}>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Operador</th>
                    <th>Acción</th>
                    <th>Cuenta</th>
                    <th>Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td className="admin-table__muted" data-label="Fecha">
                        {formatAdminDateTime(item.createdAt)}
                      </td>
                      <td data-label="Operador">
                        <span className={opsStyles.identityEmail} title={item.actor.label}>
                          {item.actor.label}
                        </span>
                      </td>
                      <td data-label="Acción">
                        <Badge variant="muted">{item.actionLabel}</Badge>
                      </td>
                      <td className="admin-table__muted" data-label="Cuenta">
                        <span className={opsStyles.identityEmail} title={item.target.label}>
                          {item.target.label}
                        </span>
                      </td>
                      <td data-label="Detalle">
                        <Button variant="ghost" onClick={() => setSelected(item)}>
                          Ver detalle
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {!loading && items.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="admin-table__empty">
                        No encontramos registros con esos filtros.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>

            {total > 0 ? (
              <div className={opsStyles.pager}>
                <p className={opsStyles.pagerMeta}>
                  Página {page} de {totalPages} · {total} registros
                </p>
                <div className={opsStyles.pagerActions}>
                  <Button
                    variant="secondary"
                    disabled={page <= 1 || loading}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Anterior
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={page >= totalPages || loading}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Siguiente
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </section>

      <BottomSheet
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title={selected?.actionLabel ?? 'Detalle de auditoría'}
        description={selected ? formatAdminDateTime(selected.createdAt) : undefined}
        actions={
          <Button block onClick={() => setSelected(null)}>
            Cerrar
          </Button>
        }
      >
        {selected ? (
          <div className={opsStyles.sectionStack}>
            <div className={opsStyles.statBox}>
              <p className={opsStyles.statLabel}>Operador</p>
              <p className={opsStyles.noteBody}>{selected.actor.label}</p>
            </div>
            <div className={opsStyles.statBox}>
              <p className={opsStyles.statLabel}>Cuenta objetivo</p>
              <p className={opsStyles.noteBody}>{selected.target.label}</p>
            </div>
            <div className={opsStyles.statBox}>
              <p className={opsStyles.statLabel}>Identificador de solicitud</p>
              <p className={opsStyles.noteMeta}>{selected.requestId}</p>
            </div>
            {Object.keys(selected.details).length > 0 ? (
              <div className={opsStyles.statBox}>
                <p className={opsStyles.statLabel}>Metadatos autorizados</p>
                <ul className={opsStyles.listClean} style={{ marginTop: 6 }}>
                  {Object.entries(selected.details).map(([k, v]) => (
                    <li key={k} className={opsStyles.noteMeta}>
                      <strong>{k}:</strong> {String(v)}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </BottomSheet>
    </div>
  );
}
