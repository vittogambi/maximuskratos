'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminFilterChip, AdminToolbar } from '@/features/admin/admin-toolbar';
import { AdminPageHeader } from '@/features/admin/admin-page-header';
import {
  downloadFilteredLeadsCsv,
  fetchAdminLeadsPage,
  type AdminPaginatedLeads,
} from '@/features/admin/admin-ops-api';
import { AppIcon } from '@/components/app-icon';
import { Badge, Button } from '@/components/ui';
import { formatAdminDateTime } from '@/lib/admin-format';
import { getAccessToken } from '@/lib/auth/auth-storage';
import styles from '@/features/admin/admin.module.css';
import opsStyles from '@/features/admin/admin-dossier.module.css';

const PAGE_SIZE = 20;

export default function AdminLeadsPage() {
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [source, setSource] = useState('ALL');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminPaginatedLeads | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const reqGen = useRef(0);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setQ(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(handle);
  }, [searchInput]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      setError('Tu sesión expiró. Vuelve a iniciar sesión.');
      setLoading(false);
      return;
    }
    const gen = ++reqGen.current;
    const ctrl = new AbortController();
    setLoading(true);
    setError('');

    fetchAdminLeadsPage(
      token,
      { q, source, sort: 'createdAt', dir: 'desc', page, pageSize: PAGE_SIZE },
      ctrl.signal,
    )
      .then((res) => {
        if (gen !== reqGen.current) return;
        setData(res);
        setLoading(false);
      })
      .catch((e) => {
        if (ctrl.signal.aborted || gen !== reqGen.current) return;
        setError(e instanceof Error ? e.message : 'No pudimos cargar esta información.');
        setLoading(false);
      });

    return () => ctrl.abort();
  }, [q, source, page, tick]);

  const handleExport = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    setExporting(true);
    setError('');
    try {
      await downloadFilteredLeadsCsv(token, { q, source, sort: 'createdAt', dir: 'desc' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos exportar el archivo.');
    } finally {
      setExporting(false);
    }
  }, [q, source]);

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const sources = data?.sources ?? [];

  return (
    <div>
      <AdminPageHeader
        title="Contactos"
        description="Consultas recibidas desde el sitio público."
        actions={
          <Button
            variant="secondary"
            onClick={() => void handleExport()}
            loading={exporting}
            loadingLabel="Exportando…"
            disabled={total === 0}
          >
            <AppIcon name="download" size={14} />
            Exportar CSV
          </Button>
        }
      />

      <section className="admin-card">
        <div className="admin-card__header">
          <div>
            <h2 className="admin-card__title">
              {loading && !data ? 'Cargando contactos…' : `${total} ${total === 1 ? 'contacto' : 'contactos'}`}
            </h2>
            <p className="admin-card__subtitle">
              {q || source !== 'ALL' ? 'Exportar CSV aplica los filtros activos' : 'Ordenados por fecha'}
            </p>
          </div>
        </div>

        <AdminToolbar
          search={searchInput}
          onSearchChange={setSearchInput}
          placeholder="Buscar por nombre, correo o mensaje"
        >
          {sources.length > 0 ? (
            <div className={styles.chips} role="group" aria-label="Filtrar por origen">
              <AdminFilterChip
                label="Todos"
                active={source === 'ALL'}
                onClick={() => {
                  setSource('ALL');
                  setPage(1);
                }}
              />
              {sources.map((src) => (
                <AdminFilterChip
                  key={src}
                  label={src}
                  active={source === src}
                  onClick={() => {
                    setSource(src);
                    setPage(1);
                  }}
                />
              ))}
            </div>
          ) : null}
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
                    <th>Contacto</th>
                    <th>Origen</th>
                    <th>Mensaje</th>
                    <th>Fecha</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && items.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="admin-table__empty">
                        Cargando contactos…
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="admin-table__empty">
                        {q || source !== 'ALL'
                          ? 'No encontramos contactos con esos filtros.'
                          : 'Todavía no hay contactos registrados.'}
                      </td>
                    </tr>
                  ) : (
                    items.map((lead) => (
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
                          {formatAdminDateTime(lead.createdAt)}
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
                  Página {page} de {totalPages} · {total} resultados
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
    </div>
  );
}
