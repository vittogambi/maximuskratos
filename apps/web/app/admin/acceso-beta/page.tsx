'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { AdminPageHeader } from '@/features/admin/admin-page-header';
import {
  authorizeBetaInvitation,
  fetchBetaInvitations,
  reissueBetaInvitation,
  revokeBetaInvitation,
  type BetaInvitationItem,
} from '@/features/admin/admin-ops-api';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { BottomSheet, Button } from '@/components/ui';
import { formatAdminDate } from '@/lib/admin-format';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { isSuperAdminRole } from '@/lib/auth/roles';
import styles from '@/features/admin/admin.module.css';

const STATUS_LABEL: Record<BetaInvitationItem['status'], string> = {
  PENDING: 'Pendiente',
  REGISTERED: 'Registrado',
  REVOKED: 'Revocado',
  EXPIRED: 'Vencido',
};

function mailLabel(status: string | null): string {
  if (!status) return 'Sin envío registrado';
  if (status === 'accepted') return 'El proveedor aceptó el envío';
  if (status === 'not_configured') return 'Envío pendiente: correo no configurado';
  if (status === 'fixture_skipped') return 'Envío omitido para cuenta de prueba';
  return 'Error de envío';
}

export default function AdminAccesoBetaPage() {
  const { user } = useAuthSession();
  const isSuper = isSuperAdminRole(user?.role);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<BetaInvitationItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(() => {
    const token = getAccessToken();
    if (!token || !isSuper) return;
    setLoading(true);
    setError('');
    void fetchBetaInvitations(token, { q: q.trim() || undefined, status: status || undefined, page })
      .then((res) => {
        setRows(res.items);
        setTotal(res.total);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'No pudimos cargar el acceso beta.'))
      .finally(() => setLoading(false));
  }, [isSuper, page, q, status]);

  useEffect(() => {
    load();
  }, [load]);

  async function onAuthorize(event: FormEvent) {
    event.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    setBusy(true);
    setNotice('');
    try {
      const res = await authorizeBetaInvitation(token, email);
      setOpen(false);
      setEmail('');
      setNotice(
        res.status === 'REGISTERED'
          ? 'Ese correo ya pertenece a una cuenta registrada.'
          : mailLabel(res.mailStatus),
      );
      load();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'No pudimos autorizar el correo.');
    } finally {
      setBusy(false);
    }
  }

  if (!isSuper) {
    return <p>Esta sección es exclusiva de superadministración.</p>;
  }

  return (
    <div className={styles.page}>
      <AdminPageHeader
        title="Acceso beta"
        description="Autoriza correos para la beta privada. El enlace secreto no se muestra aquí."
        actions={<Button variant="primary" onClick={() => setOpen(true)}>Autorizar correo</Button>}
      />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        <input value={q} onChange={(e) => { setPage(1); setQ(e.target.value); }} placeholder="Buscar correo" />
        <select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }}>
          <option value="">Todos</option>
          <option value="PENDING">Pendiente</option>
          <option value="REGISTERED">Registrado</option>
          <option value="REVOKED">Revocado</option>
          <option value="EXPIRED">Vencido</option>
        </select>
      </div>
      {notice ? <p role="status">{notice}</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      {loading ? <p>Cargando autorizaciones…</p> : null}
      <ul style={{ display: 'grid', gap: 12, padding: 0, listStyle: 'none' }}>
        {rows.map((row) => (
          <li key={row.id} style={{ display: 'grid', gap: 6 }}>
            <strong>{row.email}</strong>
            <span>{STATUS_LABEL[row.status]} · {formatAdminDate(row.createdAt)}</span>
            <span>{mailLabel(row.mailStatus)}</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {row.memberId ? <Link href={`/admin/users/${row.memberId}`}>Ver miembro</Link> : null}
              {row.status === 'PENDING' || row.status === 'EXPIRED' || row.status === 'REVOKED' ? (
                <Button
                  onClick={() => {
                    const token = getAccessToken();
                    if (!token) return;
                    void reissueBetaInvitation(token, row.id).then((res) => {
                      setNotice(mailLabel(res.mailStatus));
                      load();
                    });
                  }}
                >
                  Reenviar invitación
                </Button>
              ) : null}
              {row.status === 'PENDING' ? (
                <Button
                  variant="ghost"
                  onClick={() => {
                    const token = getAccessToken();
                    if (!token) return;
                    void revokeBetaInvitation(token, row.id).then(() => load());
                  }}
                >
                  Revocar
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      {total > rows.length ? (
        <Button onClick={() => setPage((n) => n + 1)}>Ver más</Button>
      ) : null}
      <BottomSheet open={open} onOpenChange={setOpen} title="Autorizar correo">
        <form onSubmit={(event) => void onAuthorize(event)} style={{ display: 'grid', gap: 12 }}>
          <label>
            Correo
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <Button type="submit" variant="primary" loading={busy}>Autorizar correo</Button>
        </form>
      </BottomSheet>
    </div>
  );
}
