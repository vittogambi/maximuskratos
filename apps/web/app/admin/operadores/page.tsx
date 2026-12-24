'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminEmailCell } from '@/features/admin/admin-email-cell';
import { AdminFilterChip, AdminToolbar } from '@/features/admin/admin-toolbar';
import { AdminPageHeader } from '@/features/admin/admin-page-header';
import {
  fetchAdminOperatorsFiltered,
  fetchOperatorCandidates,
  type AdminOperatorCandidate,
  type AdminOperatorCandidatesPage,
} from '@/features/admin/admin-ops-api';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { Badge, BottomSheet, Button, Toast } from '@/components/ui';
import { apiAdminUpdateUserRole } from '@/lib/api';
import { formatAdminDate } from '@/lib/admin-format';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { isSuperAdminRole, shortRoleLabel } from '@/lib/auth/roles';
import styles from '@/features/admin/admin.module.css';
import opsStyles from '@/features/admin/admin-dossier.module.css';

type OpRow = { id: string; email: string; role: 'ADMIN' | 'SUPER_ADMIN'; createdAt: string };
type RoleFilter = 'ALL' | 'SUPER_ADMIN' | 'ADMIN';

export default function AdminOperadoresPage() {
  const { user } = useAuthSession();
  const isSuper = isSuperAdminRole(user?.role);

  const [opSearchInput, setOpSearchInput] = useState('');
  const [opQ, setOpQ] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
  const [operators, setOperators] = useState<OpRow[]>([]);
  const [opLoading, setOpLoading] = useState(true);
  const [opError, setOpError] = useState('');
  const [opTick, setOpTick] = useState(0);

  const [candInput, setCandInput] = useState('');
  const [candQ, setCandQ] = useState('');
  const [candPage, setCandPage] = useState(1);
  const [candidates, setCandidates] = useState<AdminOperatorCandidatesPage | null>(null);
  const [candLoading, setCandLoading] = useState(false);
  const [candError, setCandError] = useState('');

  const [promoteTarget, setPromoteTarget] = useState<AdminOperatorCandidate | null>(null);
  const [demoteTarget, setDemoteTarget] = useState<OpRow | null>(null);
  const [mutating, setMutating] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const opGen = useRef(0);
  const candGen = useRef(0);

  useEffect(() => {
    const t = window.setTimeout(() => setOpQ(opSearchInput.trim()), 220);
    return () => window.clearTimeout(t);
  }, [opSearchInput]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setCandQ(candInput.trim());
      setCandPage(1);
    }, 260);
    return () => window.clearTimeout(t);
  }, [candInput]);

  const loadOperators = useCallback(() => {
    if (!isSuper) return;
    const token = getAccessToken();
    if (!token) return;
    const gen = ++opGen.current;
    const ctrl = new AbortController();
    setOpLoading(true);
    setOpError('');

    fetchAdminOperatorsFiltered(token, { q: opQ, role: roleFilter }, ctrl.signal)
      .then((rows) => {
        if (gen !== opGen.current) return;
        setOperators(rows);
        setOpLoading(false);
      })
      .catch((e) => {
        if (ctrl.signal.aborted || gen !== opGen.current) return;
        setOpError(e instanceof Error ? e.message : 'No pudimos cargar los operadores.');
        setOpLoading(false);
      });

    return () => ctrl.abort();
  }, [isSuper, opQ, roleFilter]);

  useEffect(() => {
    return loadOperators();
  }, [loadOperators, opTick]);

  useEffect(() => {
    if (!isSuper) return;
    const token = getAccessToken();
    if (!token) return;
    const gen = ++candGen.current;
    const ctrl = new AbortController();
    setCandLoading(true);
    setCandError('');

    fetchOperatorCandidates(token, { q: candQ, page: candPage, pageSize: 8 }, ctrl.signal)
      .then((res) => {
        if (gen !== candGen.current) return;
        setCandidates(res);
        setCandLoading(false);
      })
      .catch((e) => {
        if (ctrl.signal.aborted || gen !== candGen.current) return;
        setCandError(e instanceof Error ? e.message : 'No pudimos buscar cuentas.');
        setCandLoading(false);
      });

    return () => ctrl.abort();
  }, [isSuper, candQ, candPage, opTick]);

  async function confirmPromote() {
    if (!promoteTarget || mutating) return;
    const token = getAccessToken();
    if (!token) return;
    setMutating(true);
    try {
      await apiAdminUpdateUserRole(token, promoteTarget.id, 'ADMIN');
      setToastMsg(`Acceso administrativo concedido a ${promoteTarget.email}.`);
      setPromoteTarget(null);
      setOpTick((t) => t + 1);
    } catch (e) {
      setToastMsg(e instanceof Error ? e.message : 'No pudimos conceder el acceso.');
      setPromoteTarget(null);
    } finally {
      setMutating(false);
    }
  }

  async function confirmDemote() {
    if (!demoteTarget || mutating) return;
    const token = getAccessToken();
    if (!token) return;
    setMutating(true);
    try {
      await apiAdminUpdateUserRole(token, demoteTarget.id, 'USER');
      setToastMsg(`Acceso administrativo retirado a ${demoteTarget.email}.`);
      setDemoteTarget(null);
      setOpTick((t) => t + 1);
    } catch (e) {
      setToastMsg(e instanceof Error ? e.message : 'No pudimos retirar el acceso.');
      setDemoteTarget(null);
    } finally {
      setMutating(false);
    }
  }

  if (!isSuper) {
    return (
      <div>
        <AdminPageHeader title="Operadores" />
        <div className="admin-card" role="alert">
          <div className="admin-card__header">
            <div>
              <h2 className="admin-card__title">Acceso restringido</h2>
              <p className="admin-card__subtitle">
                La gestión de operadores está disponible solo para Superadministración.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const candItems = candidates?.items ?? [];

  return (
    <div className={opsStyles.sectionStack}>
      <AdminPageHeader
        title="Operadores"
        description="Cuentas con acceso administrativo. Los cambios se aplican en la siguiente petición y quedan registrados en auditoría."
      />

      <section className="admin-card">
        <div className="admin-card__header">
          <div>
            <h2 className="admin-card__title">
              {opLoading && operators.length === 0
                ? 'Cargando operadores…'
                : `${operators.length} ${operators.length === 1 ? 'operador' : 'operadores'}`}
            </h2>
          </div>
        </div>

        <AdminToolbar
          search={opSearchInput}
          onSearchChange={setOpSearchInput}
          placeholder="Buscar operador por correo"
        >
          <div className={styles.chips} role="group" aria-label="Filtrar por rol">
            {(['ALL', 'SUPER_ADMIN', 'ADMIN'] as const).map((r) => (
              <AdminFilterChip
                key={r}
                label={r === 'ALL' ? 'Todos' : shortRoleLabel(r)}
                active={roleFilter === r}
                onClick={() => setRoleFilter(r)}
              />
            ))}
          </div>
        </AdminToolbar>

        {opError ? (
          <div className={opsStyles.pager} role="alert">
            <p className="admin-alert admin-alert--error" style={{ margin: 0 }}>
              {opError}
            </p>
            <Button variant="secondary" onClick={() => setOpTick((t) => t + 1)}>
              Reintentar
            </Button>
          </div>
        ) : (
          <div className="admin-table-wrap" aria-busy={opLoading}>
            <table className={`admin-table admin-table--wide ${styles.mobileTable}`}>
              <thead>
                <tr>
                  <th>Operador</th>
                  <th>Rol</th>
                  <th>Alta</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {operators.map((op) => {
                  const isSelf = op.id === user?.id;
                  const canRevoke = op.role === 'ADMIN' && !isSelf;
                  return (
                    <tr key={op.id}>
                      <td data-label="Operador">
                        <AdminEmailCell email={op.email} />
                      </td>
                      <td data-label="Rol">
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <Badge variant="admin">{shortRoleLabel(op.role)}</Badge>
                          {isSelf ? <Badge variant="muted">Tú</Badge> : null}
                        </div>
                      </td>
                      <td className="admin-table__muted" data-label="Alta">
                        {formatAdminDate(op.createdAt)}
                      </td>
                      <td data-label="Acción">
                        {canRevoke ? (
                          <Button variant="ghost" onClick={() => setDemoteTarget(op)}>
                            Retirar acceso
                          </Button>
                        ) : (
                          <span className="admin-table__muted">
                            {op.role === 'SUPER_ADMIN' ? 'Protegido' : 'Sesión actual'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {!opLoading && operators.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="admin-table__empty">
                      No encontramos operadores con esos filtros.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="admin-card">
        <div className="admin-card__header">
          <div>
            <h2 className="admin-card__title">Conceder acceso administrativo</h2>
            <p className="admin-card__subtitle">
              Busca una cuenta de miembro existente para promoverla a Admin.
            </p>
          </div>
        </div>

        <AdminToolbar
          search={candInput}
          onSearchChange={setCandInput}
          placeholder="Buscar cuenta por correo"
        />

        {candError ? (
          <div className={opsStyles.pager} role="alert">
            <p className="admin-alert admin-alert--error" style={{ margin: 0 }}>
              {candError}
            </p>
          </div>
        ) : (
          <>
            <div className="admin-table-wrap" aria-busy={candLoading}>
              <table className={`admin-table admin-table--wide ${styles.mobileTable}`}>
                <thead>
                  <tr>
                    <th>Cuenta</th>
                    <th>Registro</th>
                    <th>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {candItems.map((cand) => (
                    <tr key={cand.id}>
                      <td data-label="Cuenta">
                        <AdminEmailCell email={cand.email} />
                      </td>
                      <td className="admin-table__muted" data-label="Registro">
                        {formatAdminDate(cand.createdAt)}
                      </td>
                      <td data-label="Acción">
                        <Button variant="secondary" onClick={() => setPromoteTarget(cand)}>
                          Conceder acceso
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {!candLoading && candItems.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="admin-table__empty">
                        No encontramos cuentas disponibles con esa búsqueda.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>

            {candidates && candidates.totalPages > 1 ? (
              <div className={opsStyles.pager}>
                <p className={opsStyles.pagerMeta}>
                  Página {candidates.page} de {candidates.totalPages} · {candidates.total} cuentas
                </p>
                <div className={opsStyles.pagerActions}>
                  <Button
                    variant="secondary"
                    disabled={candPage <= 1 || candLoading}
                    onClick={() => setCandPage((p) => Math.max(1, p - 1))}
                  >
                    Anterior
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={candPage >= candidates.totalPages || candLoading}
                    onClick={() => setCandPage((p) => p + 1)}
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
        open={Boolean(promoteTarget)}
        onOpenChange={(open) => {
          if (!open) setPromoteTarget(null);
        }}
        title="Conceder acceso de administrador"
        description="Revisa la cuenta antes de conceder el acceso."
        actions={
          <div className={opsStyles.pagerActions}>
            <Button variant="ghost" onClick={() => setPromoteTarget(null)} disabled={mutating}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              onClick={() => void confirmPromote()}
              loading={mutating}
              loadingLabel="Aplicando…"
            >
              Conceder acceso
            </Button>
          </div>
        }
      >
        <div className={opsStyles.sectionStack}>
          <p className={opsStyles.promoteIdentity}>{promoteTarget?.email ?? ''}</p>
          <p className={opsStyles.noteBody}>
            Esta cuenta podrá consultar miembros, revisar alertas, gestionar notas internas y solicitar recuperaciones de acceso.
          </p>
          <p className={`${opsStyles.statusBox} ${opsStyles.statusWarn}`} style={{ margin: 0 }}>
            Mientras sea administrador, dejará de tener acceso a su espacio personal. Sus datos se conservarán.
          </p>
        </div>
      </BottomSheet>

      <BottomSheet
        open={Boolean(demoteTarget)}
        onOpenChange={(open) => {
          if (!open) setDemoteTarget(null);
        }}
        title="Retirar acceso administrativo"
        description={`Cuenta afectada: ${demoteTarget?.email ?? ''}`}
        actions={
          <div className={opsStyles.pagerActions}>
            <Button variant="ghost" onClick={() => setDemoteTarget(null)} disabled={mutating}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              onClick={() => void confirmDemote()}
              loading={mutating}
              loadingLabel="Revocando…"
            >
              Confirmar retiro
            </Button>
          </div>
        }
      >
        <p className={opsStyles.noteBody}>
          La cuenta volverá al rol de miembro y perderá permisos administrativos de forma inmediata en su siguiente petición. No se borran sus datos históricos.
        </p>
      </BottomSheet>

      {toastMsg ? (
        <Toast message={toastMsg} actionLabel="Cerrar" onAction={() => setToastMsg('')} />
      ) : null}
    </div>
  );
}
