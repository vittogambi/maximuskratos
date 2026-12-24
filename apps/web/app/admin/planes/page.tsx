'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { AdminPageHeader } from '@/features/admin/admin-page-header';
import { Badge, Button, CheckboxField, TextAreaField, TextField } from '@/components/ui';
import styles from '@/features/admin/admin.module.css';
import {
  apiAdminPlans,
  apiAdminUpdateBillingSettings,
  apiAdminUpdatePlan,
  apiBillingPlans,
  type Plan,
  type PlanInput,
} from '@/lib/api';
import { formatCurrency, formatPeriod } from '@/lib/billing-format';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { isSuperAdminRole } from '@/lib/auth/roles';

type PlanFormValues = {
  priceAmount: string;
  currency: string;
  discountPct: string;
  highlightLabel: string;
  promoText: string;
  sortOrder: string;
  benefits: string;
  active: boolean;
};

function planToFormValues(plan: Plan): PlanFormValues {
  return {
    priceAmount: String(plan.priceAmount),
    currency: plan.currency,
    discountPct: plan.discountPct != null ? String(plan.discountPct) : '',
    highlightLabel: plan.highlightLabel ?? '',
    promoText: plan.promoText ?? '',
    sortOrder: String(plan.sortOrder),
    benefits: plan.benefits.join('\n'),
    active: plan.active,
  };
}

function formValuesToInput(values: PlanFormValues): PlanInput {
  return {
    priceAmount: Number(values.priceAmount),
    currency: values.currency || 'CLP',
    discountPct: values.discountPct ? Number(values.discountPct) : null,
    highlightLabel: values.highlightLabel || null,
    promoText: values.promoText || null,
    sortOrder: Number(values.sortOrder),
    benefits: values.benefits
      .split('\n')
      .map((b) => b.trim())
      .filter(Boolean),
    active: values.active,
  };
}

export default function AdminPlanesPage() {
  const { user } = useAuthSession();
  const canEditCatalog = isSuperAdminRole(user?.role);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [trialDays, setTrialDays] = useState<number | null>(null);
  const [trialDaysInput, setTrialDaysInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingTrial, setSavingTrial] = useState(false);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    Promise.all([apiAdminPlans(token), apiBillingPlans()])
      .then(([adminPlans, publicPlans]) => {
        setPlans(adminPlans);
        setTrialDays(publicPlans.trialDays);
        setTrialDaysInput(String(publicPlans.trialDays));
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Error'))
      .finally(() => setLoading(false));
  }, []);

  async function handleSaveTrialDays(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    const days = Number(trialDaysInput);
    if (!token || !Number.isFinite(days) || days < 0) return;
    setSavingTrial(true);
    setError('');
    try {
      const res = await apiAdminUpdateBillingSettings(token, days);
      setTrialDays(res.trialDays);
      setTrialDaysInput(String(res.trialDays));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo actualizar el período de prueba');
    } finally {
      setSavingTrial(false);
    }
  }

  async function handleSavePlan(id: string, values: PlanFormValues) {
    const token = getAccessToken();
    if (!token) return;
    setSaving(true);
    setError('');
    try {
      const updated = await apiAdminUpdatePlan(token, id, formValuesToInput(values));
      setPlans((prev) => prev.map((p) => (p.id === id ? updated : p)));
      setEditingId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el plan');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(plan: Plan) {
    const token = getAccessToken();
    if (!token) return;
    setError('');
    try {
      const updated = await apiAdminUpdatePlan(token, plan.id, { active: !plan.active });
      setPlans((prev) => prev.map((p) => (p.id === plan.id ? updated : p)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo actualizar el plan');
    }
  }

  if (loading) {
    return (
      <div className="admin-loading">
        <span className="auth-spinner" aria-hidden />
        <p>Cargando planes…</p>
      </div>
    );
  }

  return (
    <div>
      <AdminPageHeader
        title="Catálogo de membresías"
        description="Planes comerciales de suscripción. Son independientes de los planes personales de cambio de cada miembro."
      />

      {error ? <p className="admin-alert admin-alert--error">{error}</p> : null}

      <section className="admin-card" style={{ marginBottom: '1.5rem' }}>
        <div className="admin-card__header">
          <div>
            <h2 className="admin-card__title">Período de prueba global</h2>
            <p className="admin-card__subtitle">
              Días de prueba gratuita para nuevos registros
              {trialDays != null ? ` · actual: ${trialDays} días` : ''}
            </p>
          </div>
        </div>
        {canEditCatalog ? (
          <form className={`admin-plan-form ${styles.inlineForm}`} onSubmit={handleSaveTrialDays}>
            <TextField
              className={styles.narrowField}
              id="trial-days"
              label="Días de prueba"
              type="number"
              inputMode="numeric"
              min={0}
              value={trialDaysInput}
              onChange={(e) => setTrialDaysInput(e.target.value)}
            />
            <Button type="submit" variant="primary" loading={savingTrial} loadingLabel="Guardando…">
              Guardar
            </Button>
          </form>
        ) : (
          <p className="admin-card__note">Solo lectura. La edición comercial del catálogo está reservada a Superadmin.</p>
        )}
      </section>

      <section className="admin-card">
        <div className="admin-card__header">
          <div>
            <h2 className="admin-card__title">{plans.length} planes</h2>
            <p className="admin-card__subtitle">Activos e inactivos, ordenados por posición</p>
          </div>
        </div>

        <div className="admin-table-wrap">
          <table className={`admin-table admin-table--wide admin-table--plans ${styles.mobileTable}`}>
            <thead>
              <tr>
                <th>Plan</th>
                <th>Precio</th>
                <th>Descuento</th>
                <th>Estado</th>
                <th>Orden</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {plans.map((plan) => (
                <PlanRow
                  key={plan.id}
                  plan={plan}
                  canEdit={canEditCatalog}
                  editing={canEditCatalog && editingId === plan.id}
                  saving={saving}
                  onEdit={() => setEditingId(plan.id)}
                  onCancelEdit={() => setEditingId(null)}
                  onToggleActive={() => handleToggleActive(plan)}
                  onSave={(values) => handleSavePlan(plan.id, values)}
                />
              ))}
              {plans.length === 0 ? (
                <tr>
                  <td colSpan={6} className="admin-table__empty">
                    Sin planes configurados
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

function PlanRow({
  plan,
  canEdit,
  editing,
  saving,
  onEdit,
  onCancelEdit,
  onToggleActive,
  onSave,
}: {
  plan: Plan;
  canEdit: boolean;
  editing: boolean;
  saving: boolean;
  onEdit: () => void;
  onCancelEdit: () => void;
  onToggleActive: () => void;
  onSave: (values: PlanFormValues) => void;
}) {
  return (
    <>
      <tr>
        <td className="admin-table__primary" data-label="Plan">
          <span className="admin-table__name">{plan.name}</span>
          {formatPeriod(plan.periodMonths) !== plan.name ? (
            <span className="admin-table__meta">{formatPeriod(plan.periodMonths)}</span>
          ) : null}
        </td>
        <td data-label="Precio">{formatCurrency(plan.priceAmount, plan.currency)}</td>
        <td className="admin-table__muted" data-label="Descuento">{plan.discountPct != null ? `${plan.discountPct}%` : '—'}</td>
        <td data-label="Estado">
          {canEdit ? (
            <Button variant="ghost" onClick={onToggleActive}>
              <Badge variant={plan.active ? 'success' : 'muted'}>{plan.active ? 'Activo' : 'Inactivo'}</Badge>
            </Button>
          ) : (
            <Badge variant={plan.active ? 'success' : 'muted'}>{plan.active ? 'Activo' : 'Inactivo'}</Badge>
          )}
        </td>
        <td className="admin-table__muted" data-label="Orden">{plan.sortOrder}</td>
        <td data-label="Acciones">
          {canEdit ? (
            <Button aria-expanded={editing} onClick={editing ? onCancelEdit : onEdit}>
              {editing ? 'Cerrar' : 'Editar'}
            </Button>
          ) : (
            <span className="admin-table__muted">Solo lectura</span>
          )}
        </td>
      </tr>
      {editing ? (
        <tr>
          <td colSpan={6} style={{ padding: 0 }}>
            <PlanForm initial={planToFormValues(plan)} saving={saving} onCancel={onCancelEdit} onSave={onSave} />
          </td>
        </tr>
      ) : null}
    </>
  );
}

function PlanForm({
  initial,
  saving,
  onCancel,
  onSave,
}: {
  initial: PlanFormValues;
  saving: boolean;
  onCancel: () => void;
  onSave: (values: PlanFormValues) => void;
}) {
  const [values, setValues] = useState(initial);

  function set<K extends keyof PlanFormValues>(key: K, value: PlanFormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <form
      className="admin-plan-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(values);
      }}
    >
      <div className={styles.fieldGrid}>
        <TextField
          id="plan-price"
          label="Precio"
          type="number"
          inputMode="numeric"
          min={0}
          value={values.priceAmount}
          onChange={(e) => set('priceAmount', e.target.value)}
          required
        />
        <TextField
          id="plan-currency"
          label="Moneda"
          value={values.currency}
          onChange={(e) => set('currency', e.target.value.toUpperCase())}
          maxLength={8}
        />
        <TextField
          id="plan-discount"
          label="Descuento (%)"
          type="number"
          inputMode="numeric"
          min={0}
          max={100}
          value={values.discountPct}
          onChange={(e) => set('discountPct', e.target.value)}
        />
        <TextField
          id="plan-highlight"
          label="Etiqueta destacada"
          value={values.highlightLabel}
          onChange={(e) => set('highlightLabel', e.target.value)}
          maxLength={40}
          placeholder="Más elegido"
        />
        <TextField
          id="plan-promo"
          label="Texto promocional"
          value={values.promoText}
          onChange={(e) => set('promoText', e.target.value)}
          maxLength={80}
          placeholder="Ahorra 22% vs. mensual"
        />
        <TextField
          id="plan-sort"
          label="Orden"
          type="number"
          inputMode="numeric"
          value={values.sortOrder}
          onChange={(e) => set('sortOrder', e.target.value)}
        />
      </div>

      <TextAreaField
        className={styles.stack}
        id="plan-benefits"
        label="Beneficios (uno por línea)"
        value={values.benefits}
        onChange={(e) => set('benefits', e.target.value)}
      />

      <div className={styles.stack}>
        <CheckboxField
          checked={values.active}
          onCheckedChange={(checked) => set('active', checked)}
          label="Plan activo (visible en /precios)"
        />
      </div>

      <div className={styles.formActions}>
        <Button type="submit" variant="primary" loading={saving} loadingLabel="Guardando…">
          Guardar
        </Button>
        <Button onClick={onCancel} disabled={saving}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
