'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AdminEmailCell } from '@/features/admin/admin-email-cell';
import { AdminFilterChip, AdminToolbar } from '@/features/admin/admin-toolbar';
import { AdminPageHeader } from '@/features/admin/admin-page-header';
import {
  fetchAdminMembers,
  type AdminMemberListItem,
  type AdminPaginatedUsers,
} from '@/features/admin/admin-ops-api';
import { Badge, Button } from '@/components/ui';
import { formatAdminDate } from '@/lib/admin-format';
import { getAccessToken } from '@/lib/auth/auth-storage';
import styles from '@/features/admin/admin.module.css';
import opsStyles from '@/features/admin/admin-dossier.module.css';

type FoundationFilter = 'all' | 'confirmed' | 'pending';
type PlansFilter = 'all' | 'active' | 'none';

const PAGE_SIZE = 20;

function explorationLabel(state: AdminMemberListItem['diagnosticState']): string {
  if (state === 'COMPLETED') return 'Completada';
  if (state === 'IN_PROGRESS') return 'En curso';
  return 'Sin comenzar';
}

function AdminMembersInner() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const urlQ = searchParams.get('q') ?? '';
  const urlFoundation = (searchParams.get('foundation') as FoundationFilter) || 'all';
  const urlPlans = (searchParams.get('plans') as PlansFilter) || 'all';
  const urlPage = Math.max(1, Number(searchParams.get('page')) || 1);

  const [searchInput, setSearchInput] = useState(urlQ);
  const [data, setData] = useState<AdminPaginatedUsers | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const requestGen = useRef(0);

  const updateUrl = useCallback(
    (patch: { q?: string; foundation?: FoundationFilter; plans?: PlansFilter; page?: number }) => {
      const next = new URLSearchParams(searchParams.toString());
      if (patch.q !== undefined) {
        if (patch.q.trim()) next.set('q', patch.q.trim());
        else next.delete('q');
      }
      if (patch.foundation !== undefined) {
        if (patch.foundation === 'all') next.delete('foundation');
        else next.set('foundation', patch.foundation);
      }
      if (patch.plans !== undefined) {
        if (patch.plans === 'all') next.delete('plans');
        else next.set('plans', patch.plans);
      }
      if (patch.page !== undefined) {
        if (patch.page <= 1) next.delete('page');
        else next.set('page', String(patch.page));
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  // Debounced server search synced to URL
  useEffect(() => {
    if (searchInput.trim() === urlQ.trim()) return;
    const handle = window.setTimeout(() => {
      updateUrl({ q: searchInput, page: 1 });
    }, 260);
    return () => window.clearTimeout(handle);
  }, [searchInput, urlQ, updateUrl]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      setError('Tu sesión expiró. Vuelve a iniciar sesión.');
      setLoading(false);
      return;
    }

    const gen = ++requestGen.current;
    const ctrl = new AbortController();
    setLoading(true);
    setError('');

    fetchAdminMembers(
      token,
      {
        q: urlQ,
        foundation: urlFoundation,
        plans: urlPlans,
        sort: 'createdAt',
        dir: 'desc',
        page: urlPage,
        pageSize: PAGE_SIZE,
      },
      ctrl.signal,
    )
      .then((res) => {
        if (gen !== requestGen.current) return;
        setData(res);
        setLoading(false);
      })
      .catch((e) => {
        if (ctrl.signal.aborted || gen !== requestGen.current) return;
        setError(e instanceof Error ? e.message : 'No pudimos cargar esta información.');
        setLoading(false);
      });

    return () => ctrl.abort();
  }, [urlQ, urlFoundation, urlPlans, urlPage, tick]);

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const hasFilters = Boolean(urlQ.trim() || urlFoundation !== 'all' || urlPlans !== 'all');
  const currentSearch = searchParams.toString();
  const returnQuery = currentSearch ? `?from=${encodeURIComponent(currentSearch)}` : '';

  return (
    <div>
      <AdminPageHeader
        title="Miembros"
        description="Directorio de miembros con estado de Fundación, planes activos y acceso a su ficha."
      />

      <section className="admin-card">
        <div className="admin-card__header">
          <div>
            <h2 className="admin-card__title">
              {loading && !data ? 'Cargando miembros…' : `${total} ${total === 1 ? 'miembro' : 'miembros'}`}
            </h2>
            <p className="admin-card__subtitle">
              {hasFilters ? 'Resultados con filtros activos' : 'Ordenados por fecha de registro'}
            </p>
          </div>
          {hasFilters ? (
            <Button
              variant="ghost"
              onClick={() => {
                setSearchInput('');
                updateUrl({ q: '', foundation: 'all', plans: 'all', page: 1 });
              }}
            >
              Limpiar filtros
            </Button>
          ) : null}
        </div>

        <AdminToolbar
          search={searchInput}
          onSearchChange={setSearchInput}
          placeholder="Buscar por nombre o correo"
        >
          <div className={styles.chips} role="group" aria-label="Filtrar por Fundación">
            {(['all', 'confirmed', 'pending'] as const).map((val) => (
              <AdminFilterChip
                key={val}
                label={
                  val === 'all'
                    ? 'Toda Fundación'
                    : val === 'confirmed'
                      ? 'Fundación lista'
                      : 'Fundación pendiente'
                }
                active={urlFoundation === val}
                onClick={() => updateUrl({ foundation: val, page: 1 })}
              />
            ))}
          </div>
          <div className={styles.chips} role="group" aria-label="Filtrar por planes activos">
            {(['all', 'active', 'none'] as const).map((val) => (
              <AdminFilterChip
                key={val}
                label={
                  val === 'all' ? 'Todos los planes' : val === 'active' ? 'Con plan activo' : 'Sin plan activo'
                }
                active={urlPlans === val}
                onClick={() => updateUrl({ plans: val, page: 1 })}
              />
            ))}
          </div>
        </AdminToolbar>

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
                    <th>Correo</th>
                    <th>Registro</th>
                    <th>Fundación</th>
                    <th>Planes activos</th>
                    <th>Exploración</th>
                    <th>Ficha</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && items.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="admin-table__empty">
                        Cargando miembros…
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="admin-table__empty">
                        {hasFilters
                          ? 'No encontramos miembros con esos filtros.'
                          : 'Todavía no hay miembros registrados.'}
                      </td>
                    </tr>
                  ) : (
                    items.map((member) => (
                      <tr key={member.id}>
                        <td data-label="Correo">
                          <AdminEmailCell email={member.email} />
                        </td>
                        <td className="admin-table__muted" data-label="Registro">
                          {formatAdminDate(member.createdAt)}
                        </td>
                        <td data-label="Fundación">
                          <Badge variant={member.foundationConfirmed ? 'success' : 'muted'}>
                            {member.foundationConfirmed ? 'Completada' : 'Pendiente'}
                          </Badge>
                        </td>
                        <td className="admin-table__muted" data-label="Planes activos">
                          {member.activePlansCount}
                        </td>
                        <td data-label="Exploración">
                          <Badge variant={member.diagnosticState === 'COMPLETED' ? 'success' : 'muted'}>
                            {explorationLabel(member.diagnosticState)}
                          </Badge>
                        </td>
                        <td data-label="Ficha">
                          <Link
                            className={styles.tableLink}
                            href={`/admin/users/${member.id}/recorrido${returnQuery}`}
                          >
                            Ver ficha
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {total > 0 ? (
              <div className={opsStyles.pager}>
                <p className={opsStyles.pagerMeta}>
                  Página {urlPage} de {totalPages} · {total} resultados
                </p>
                <div className={opsStyles.pagerActions}>
                  <Button
                    variant="secondary"
                    disabled={urlPage <= 1 || loading}
                    onClick={() => updateUrl({ page: urlPage - 1 })}
                  >
                    Anterior
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={urlPage >= totalPages || loading}
                    onClick={() => updateUrl({ page: urlPage + 1 })}
                  >
                    Siguiente
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<div className="admin-loading"><p>Cargando miembros…</p></div>}>
      <AdminMembersInner />
    </Suspense>
  );
}
