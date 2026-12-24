'use client';

import { useCallback, useEffect, useState } from 'react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  cancelMyMembership,
  createBillingCheckout,
  fetchMyMembership,
  reactivateMyMembership,
  simulateBillingSandbox,
  type MembershipView,
} from '@/features/account/billing-api';
import { MemberPage } from '@/components/member/MemberPage';
import { MemberError, MemberLoading } from '@/components/member/MemberState';
import { Button } from '@/components/ui/Button';
import styles from './MembershipScreen.module.css';

const STATE_LABEL: Record<MembershipView['entitlement']['state'], string> = {
  EARLY_ACCESS: 'Acceso anticipado',
  TRIAL: 'Período de prueba',
  AUTHORIZED_UNPAID: 'Autorizada, pago pendiente',
  ACTIVE_PAID: 'Membresía activa',
  PAYMENT_ISSUE: 'Problema de pago',
  REFUNDED: 'Pago reembolsado',
  CHARGEBACK: 'Contracargo',
  CANCELED_IN_PERIOD: 'Cancelada (acceso vigente)',
  EXPIRED: 'Membresía vencida',
};

function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: currency || 'CLP',
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'long', year: 'numeric' }).format(dt);
}

export function MembershipScreen() {
  const [data, setData] = useState<MembershipView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedCode, setSelectedCode] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    const token = getAccessToken();
    if (!token) {
      setError('Inicia sesión para consultar tu membresía.');
      return;
    }
    fetchMyMembership(token)
      .then((res) => {
        setData(res);
        setSelectedCode((current) => current || res.catalog.plans[0]?.code || '');
      })
      .catch(() => setError('No pudimos cargar el estado de tu membresía.'));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const runAction = async (fn: (token: string) => Promise<unknown>, okMsg: string) => {
    const token = getAccessToken();
    if (!token || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      await fn(token);
      setNotice(okMsg);
      load();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'No pudimos completar la operación.');
    } finally {
      setBusy(false);
    }
  };

  if (error) return <MemberError title="Membresía" message={error} onRetry={load} />;
  if (!data) return <MemberLoading label="Cargando tu membresía…" lines={3} />;

  const { entitlement, subscription, catalog, payments } = data;
  const display = data.display ?? {
    phase: 'EARLY_ACCESS' as const,
    provider: 'NOT_IMPLEMENTED' as const,
    showNextCharge: false,
    showContractedAmount: false,
    showPayments: false,
    showCancel: false,
    showReactivate: false,
    showCheckout: false,
    showSandbox: false,
  };
  const isWarning = entitlement.state === 'PAYMENT_ISSUE' || entitlement.state === 'EXPIRED' || entitlement.state === 'REFUNDED' || entitlement.state === 'CHARGEBACK' || entitlement.state === 'AUTHORIZED_UNPAID';

  return (
    <MemberPage title="Membresía">
      <div className={styles.stack}>
        <section className={`${styles.hero} ${isWarning ? styles.heroWarn : ''}`} aria-labelledby="mk-mem-state">
          <div className={styles.heroTop}>
            <p className={styles.eyebrow}>Un único acceso MK</p>
            <span className={`${styles.badge} ${isWarning ? styles.badgeWarn : ''}`}>
              {STATE_LABEL[entitlement.state]}
            </span>
          </div>
          <h2 id="mk-mem-state" className={styles.heroTitle}>
            {entitlement.reason}
          </h2>
          <dl className={styles.metaGrid}>
            {display.phase === 'EARLY_ACCESS' || entitlement.state === 'EARLY_ACCESS' ? (
              <div>
                <dt>Estado vigente</dt>
                <dd>Acceso anticipado activo sin cobros</dd>
              </div>
            ) : (
              <div>
                <dt>Prueba</dt>
                <dd>{catalog.trialDays} días sin cobro previo</dd>
              </div>
            )}
            {display.showNextCharge && subscription?.currentPeriodEnd ? (
              <div>
                <dt>{subscription.cancelAtPeriodEnd ? 'Acceso hasta' : 'Próximo cobro'}</dt>
                <dd>{formatDate(subscription.currentPeriodEnd)}</dd>
              </div>
            ) : null}
            {display.showContractedAmount && subscription?.priceSnapshotAmount ? (
              <div>
                <dt>Valor contratado</dt>
                <dd>{formatMoney(subscription.priceSnapshotAmount, subscription.priceSnapshotCurrency ?? 'CLP')}</dd>
              </div>
            ) : null}
          </dl>
          <p className={styles.guarantee}>
            Si cancelas o vence tu período, tus respuestas, planes, semanas y memoria se conservan intactos.
          </p>
        </section>

        {notice ? <p className={styles.notice} role="status">{notice}</p> : null}

        {display.showSandbox && catalog.plans.length > 0 ? (
          <section className={styles.card} aria-labelledby="mk-mem-plans">
            <p className={styles.eyebrow}>Periodicidad</p>
            <h2 id="mk-mem-plans" className={styles.sectionTitle}>
              El mismo producto, tú eliges cada cuánto pagar
            </h2>
            <div className={styles.planList} role="radiogroup" aria-label="Periodicidad de membresía">
              {catalog.plans.map((plan) => {
                const active = selectedCode === plan.code;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`${styles.planOption} ${active ? styles.planOptionActive : ''}`}
                    onClick={() => setSelectedCode(plan.code)}
                  >
                    <div className={styles.planHead}>
                      <strong>{plan.name}</strong>
                      {plan.highlightLabel ? <span className={styles.planTag}>{plan.highlightLabel}</span> : null}
                    </div>
                    <span className={styles.planPrice}>
                      {formatMoney(plan.priceAmount, plan.currency)}
                    </span>
                    <span className={styles.planSub}>
                      Cada {plan.periodMonths} {plan.periodMonths === 1 ? 'mes' : 'meses'}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className={styles.meta}>
              Esto es una simulación local. Mercado Pago no está conectado y no se genera un enlace de pago.
            </p>
          </section>
        ) : null}

        {display.showCancel || display.showReactivate ? (
          <section className={styles.card} aria-labelledby="mk-mem-manage">
            <h2 id="mk-mem-manage" className={styles.sectionTitle}>Gestión de suscripción</h2>
            <div className={styles.actions}>
              {display.showCancel ? (
                <Button
                  variant="danger"
                  loading={busy}
                  onClick={() =>
                    void runAction(
                      (token) => cancelMyMembership(token),
                      'Suscripción cancelada. Tus datos personales y planes permanecen intactos.',
                    )
                  }
                >
                  Cancelar suscripción
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  loading={busy}
                  onClick={() =>
                    void runAction(
                      (token) => reactivateMyMembership(token),
                      'Suscripción reactivada.',
                    )
                  }
                >
                  Reactivar membresía
                </Button>
              )}
            </div>
          </section>
        ) : null}

        {display.showPayments && payments.length > 0 ? (
          <section className={styles.card} aria-labelledby="mk-mem-payments">
            <h2 id="mk-mem-payments" className={styles.sectionTitle}>Historial de pagos</h2>
            <ul className={styles.paymentList}>
              {payments.map((p) => (
                <li key={p.id} className={styles.paymentRow}>
                  <span>{formatDate(p.paidAt ?? p.createdAt)}</span>
                  <strong>{formatMoney(p.amount, p.currency)}</strong>
                  <span className={styles.paymentStatus}>
                    {p.status === 'APPROVED' ? 'Confirmado' : p.status === 'REJECTED' ? 'Rechazado' : p.status}
                  </span>
                </li>
              ))}
            </ul>
            <p className={styles.meta}>
              Esta constancia registra el estado del proveedor y no reemplaza un documento tributario oficial.
            </p>
          </section>
        ) : null}

        {display.showSandbox ? (
          <details className={styles.sandboxFold}>
            <summary className={styles.sandboxSummary}>Simulación comercial (entorno sandbox, sin cobros reales)</summary>
            <div className={styles.sandboxActions}>
              <Button
                variant="secondary"
                disabled={busy || !selectedCode}
                onClick={() =>
                  void runAction(
                    (token) =>
                      createBillingCheckout(token, {
                        planCode: selectedCode,
                        idempotencyKey: `sbx-${selectedCode}-${Date.now()}`,
                      }),
                    'Intento de checkout sandbox creado.',
                  )
                }
              >
                1. Crear checkout sandbox
              </Button>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => void runAction((t) => simulateBillingSandbox(t, 'APPROVE'), 'Suscripción confirmada en sandbox.')}
              >
                2. Confirmar pago
              </Button>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => void runAction((t) => simulateBillingSandbox(t, 'PAYMENT_FAILED'), 'Pago rechazado simulado.')}
              >
                3. Simular fallo de pago
              </Button>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => void runAction((t) => simulateBillingSandbox(t, 'RECOVER'), 'Pago recuperado en sandbox.')}
              >
                4. Recuperar pago
              </Button>
            </div>
          </details>
        ) : null}
      </div>
    </MemberPage>
  );
}
