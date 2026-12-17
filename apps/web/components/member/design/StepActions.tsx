'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Clock, Minus, Pencil, Plus, Repeat } from 'lucide-react';
import { useLeaveGuard } from '@/components/app-shell/LeaveGuard';
import { Button } from '@/components/ui/Button';
import { cardClassName } from '@/components/ui/Card';
import { CheckboxField } from '@/components/ui/Checkbox';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { TextAreaField, TextField } from '@/components/ui/Field';
import { MkIcon, templateIconConcept } from '@/components/ui/MkIcon';
import { cn } from '@/lib/cn';
import { DesignStepContext } from './DesignStepContext';
import { getAccessToken } from '@/lib/auth-storage';
import { designSaveError } from '@/lib/design-flow';
import { patchDesign, type ContentMark, type DesignAction, type DesignView, type Template } from '@/lib/intervention-api';
import {
  MARK_LABELS,
  NOTHING_TO_PROTECT,
  TRIGGER_LOAD_NOTE,
  actionsForSave,
  emptyAction,
  isNothingToProtect,
  loadLine,
  moveItem,
  planHasTriggerActions,
  protectNoteForEditor,
  substantiveActionCount,
  weeklyLoad,
  withTemplateMinimum,
} from '@/lib/plan-design';
import styles from './StepActions.module.css';

type Props = { design: DesignView; onSaved: (view: DesignView, next?: number) => void };

const MAX_ACTIONS = 6;
const MAX_OBSTACLES = 3;

function minutes(value: string): number {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

function scheduleBadges(schedule: DesignAction['schedule']): string[] {
  const length = `${schedule.minutesPerOccasion} min`;
  if (schedule.kind === 'WEEKLY') {
    const times = schedule.occasionsPerWeek === 1 ? '1 vez por semana' : `${schedule.occasionsPerWeek} veces por semana`;
    return [times, length];
  }
  if (schedule.kind === 'ONCE') return [`Semana ${schedule.week}`, length];
  return [schedule.trigger, length];
}

function ActionEditor({
  action,
  index,
  count,
  horizon,
  template,
  marks,
  restricted,
  flagged,
  open,
  onToggle,
  onChange,
  onMove,
  onRemove,
}: {
  action: DesignAction;
  index: number;
  count: number;
  horizon: number;
  template: Template | null;
  marks: ContentMark[];
  restricted: string | null;
  flagged: boolean;
  open: boolean;
  onToggle: () => void;
  onChange: (next: DesignAction) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
}) {
  const id = `mk-dp-action-${index}`;
  const schedule = action.schedule;
  const fromTemplate = action.source.kind === 'TEMPLATE' && template ? template : null;
  const tools = (extra?: ReactNode) => (
    <div className={styles.tools}>
      <Button variant="ghost" aria-expanded={open} aria-controls={`${id}-form`} onClick={onToggle}>{open ? 'Listo' : 'Editar'}</Button>
      {extra}
      {count > 1 ? (
        <span className={styles.order}>
          <Button disabled={index === 0} aria-label={`Subir la acción ${index + 1}`} onClick={() => onMove(index - 1)}>Subir</Button>
          <Button disabled={index === count - 1} aria-label={`Bajar la acción ${index + 1}`} onClick={() => onMove(index + 1)}>Bajar</Button>
        </span>
      ) : null}
    </div>
  );
  if (!open) {
    const iconConcept = fromTemplate ? templateIconConcept(fromTemplate.id) : 'tool.accion';
    const [freqLabel, durLabel] = scheduleBadges(schedule);
    return (
      <article className={cn(cardClassName({ padded: true }), styles.action, (flagged || restricted) && styles.flagged)} aria-label={`Acción ${index + 1}`}>
        <div className={styles.cardHeader}>
          <span className={styles.actionIcon} aria-hidden="true">
            <MkIcon concept={iconConcept} size={18} />
          </span>
          <div className={styles.cardHeading}>
            <p className={styles.title}>{action.title.trim() || 'Acción sin describir'}</p>
            <p className={styles.origin}>
              {fromTemplate ? 'Acción sugerida, editable' : 'Acción propia'}
            </p>
          </div>
          <Button
            variant="icon"
            aria-label={`Editar acción ${index + 1}`}
            aria-expanded={open}
            aria-controls={`${id}-form`}
            onClick={onToggle}
          >
            <Pencil size={16} aria-hidden="true" />
          </Button>
        </div>

        <div className={styles.scheduleRow}>
          <span className={styles.scheduleItem}>
            <Repeat size={14} aria-hidden="true" />
            <span>{freqLabel}</span>
          </span>
          <span className={styles.scheduleItem}>
            <Clock size={14} aria-hidden="true" />
            <span>{durLabel}</span>
          </span>
        </div>

        {action.cue?.trim() ? <p className={styles.meta}>{action.cue}</p> : null}
        {action.doneWhen.trim() ? (
          <div className={styles.doneWhenBlock}>
            <p className={styles.doneWhenLabel}>La darás por hecha cuando</p>
            <p className={styles.doneWhenValue}>{action.doneWhen}</p>
          </div>
        ) : null}
        {flagged ? <p className={styles.error}>Falta completar esta acción.</p> : null}
        {restricted ? <p className={styles.error}>{restricted}</p> : null}
        {count > 1 ? tools() : null}
      </article>
    );
  }
  const scheduleOptions = [
    { value: 'WEEKLY', title: 'Cada semana' },
    { value: 'ONCE', title: 'Una vez' },
    ...(action.source.kind === 'TEMPLATE' && template?.schedule.kind === 'TRIGGER' ? [{ value: 'TRIGGER', title: 'Cuando ocurra' }] : []),
  ];
  return (
    <fieldset id={`${id}-form`} className={cn(cardClassName({ padded: true }), styles.action, flagged && styles.flagged)} aria-labelledby={`${id}-legend`}>
      <legend id={`${id}-legend`} className={styles.head}>
        Acción {index + 1}{fromTemplate ? ', sugerida' : ''}
      </legend>
      <TextAreaField
        label="Qué harás"
        rows={2}
        grow
        value={action.title}
        maxLength={180}
        aria-invalid={flagged && action.title.trim().length < 3}
        onChange={(event) => onChange({ ...action, title: event.target.value })}
      />

      <ChoiceGroup
        name={`${id}-kind`}
        aria-label={`Frecuencia de la acción ${index + 1}`}
        value={schedule.kind}
        onValueChange={(kind) => {
          if (kind === 'WEEKLY') onChange({ ...action, schedule: { kind: 'WEEKLY', occasionsPerWeek: 1, minutesPerOccasion: schedule.minutesPerOccasion } });
          else if (kind === 'ONCE') onChange({ ...action, schedule: { kind: 'ONCE', week: 1, minutesPerOccasion: schedule.minutesPerOccasion } });
          else if (template?.schedule.kind === 'TRIGGER') onChange({ ...action, schedule: { kind: 'TRIGGER', trigger: template.schedule.trigger, minutesPerOccasion: schedule.minutesPerOccasion } });
        }}
      >
        {scheduleOptions.map((option) => <ChoiceOption key={option.value} value={option.value} title={option.title} />)}
      </ChoiceGroup>
      <div className={styles.row}>
        {schedule.kind === 'WEEKLY' ? (
          <div style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-secondary)' }}>Veces por semana</span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                aria-label="Restar vez por semana"
                disabled={schedule.occasionsPerWeek <= 1}
                onClick={() => onChange({ ...action, schedule: { ...schedule, occasionsPerWeek: Math.max(1, schedule.occasionsPerWeek - 1) } })}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 10,
                  border: '1px solid rgba(255,255,255,0.14)',
                  background: '#101216',
                  color: '#f3f1ed',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: schedule.occasionsPerWeek <= 1 ? 'not-allowed' : 'pointer',
                  opacity: schedule.occasionsPerWeek <= 1 ? 0.45 : 1,
                }}
              >
                <Minus size={16} aria-hidden="true" />
              </button>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={7}
                aria-label="Veces por semana"
                value={schedule.occasionsPerWeek}
                onChange={(event) => onChange({ ...action, schedule: { ...schedule, occasionsPerWeek: Math.min(7, Math.max(1, Number(event.target.value) || 1)) } })}
                style={{
                  width: 56,
                  minHeight: 44,
                  textAlign: 'center',
                  borderRadius: 10,
                  border: '1px solid rgba(255,255,255,0.14)',
                  background: '#101216',
                  color: '#f3f1ed',
                  fontSize: 16,
                  fontWeight: 700,
                }}
              />
              <button
                type="button"
                aria-label="Sumar vez por semana"
                disabled={schedule.occasionsPerWeek >= 7}
                onClick={() => onChange({ ...action, schedule: { ...schedule, occasionsPerWeek: Math.min(7, schedule.occasionsPerWeek + 1) } })}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 10,
                  border: '1px solid rgba(255,255,255,0.14)',
                  background: '#101216',
                  color: '#f3f1ed',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: schedule.occasionsPerWeek >= 7 ? 'not-allowed' : 'pointer',
                  opacity: schedule.occasionsPerWeek >= 7 ? 0.45 : 1,
                }}
              >
                <Plus size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}
        {schedule.kind === 'ONCE' ? (
          <div style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-secondary)' }}>¿En qué semana?</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }} role="radiogroup" aria-label="¿En qué semana?">
              {Array.from({ length: horizon }, (_, n) => n + 1).map((n) => {
                const active = schedule.week === n;
                return (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onChange({ ...action, schedule: { ...schedule, week: n } })}
                    style={{
                      minHeight: 40,
                      padding: '6px 12px',
                      borderRadius: 10,
                      border: active ? '1px solid #ddb878' : '1px solid rgba(255,255,255,0.1)',
                      background: active ? 'rgba(221,184,120,0.16)' : '#101216',
                      color: active ? '#f8e5bf' : '#f3f1ed',
                      font: 'inherit',
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {n === 1 ? 'Semana 1' : `Semana ${n}`}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
        {schedule.kind === 'TRIGGER' ? <p className={styles.meta}>{schedule.trigger}. No tiene días fijos.</p> : null}
        <TextField
          label="Minutos"
          inputMode="numeric"
          value={String(schedule.minutesPerOccasion)}
          onChange={(event) => onChange({ ...action, schedule: { ...schedule, minutesPerOccasion: minutes(event.target.value) } })}
        />
      </div>

      <TextField
        label="¿Cuándo? (opcional)"
        value={action.cue ?? ''}
        maxLength={200}
        placeholder="Después de cenar. El día lo eliges en la semana."
        onChange={(event) => onChange({ ...action, cue: event.target.value })}
      />
      <TextAreaField
        label="La darás por hecha cuando"
        rows={2}
        value={action.doneWhen}
        maxLength={500}
        aria-invalid={flagged && !action.doneWhen.trim()}
        onChange={(event) => onChange({ ...action, doneWhen: event.target.value })}
      />
      <TextField
        label="El paso mínimo (opcional)"
        value={action.minimum ?? ''}
        maxLength={500}
        onChange={(event) => onChange({ ...action, minimum: event.target.value })}
      />
      {fromTemplate && action.source.kind === 'TEMPLATE' ? (
        <CheckboxField
          checked={action.source.usesMinimum}
          onCheckedChange={(checked) => onChange(withTemplateMinimum(action, fromTemplate, checked))}
          label={`Empezar con menos: ${fromTemplate.minimum.text}`}
        />
      ) : null}
      {marks.length ? (
        <fieldset className={styles.marks}>
          <legend className={styles.legend}>Cuida lo que importa</legend>
          {marks.map((mark) => (
            <CheckboxField
              key={mark}
              checked={action.contentTags.includes(mark)}
              onCheckedChange={(checked) => onChange({ ...action, contentTags: checked ? [...action.contentTags, mark] : action.contentTags.filter((tag) => tag !== mark) })}
              label={MARK_LABELS[mark]}
            />
          ))}
          <small className={styles.marksNote}>Estas consideraciones ayudan a incorporar las precauciones adecuadas al diseñar tu plan.</small>
        </fieldset>
      ) : null}
      {restricted ? <p className={styles.error} role="alert">{restricted}</p> : null}
      {tools(<Button variant="danger" aria-label={`Eliminar la acción ${index + 1}`} onClick={onRemove}>Eliminar</Button>)}
    </fieldset>
  );
}

export function StepActions({ design, onSaved }: Props) {
  const horizon = design.result.horizonWeeks;
  const template = design.template;
  const [actions, setActions] = useState<DesignAction[]>(design.actions);
  const [obstacles, setObstacles] = useState(design.obstacles.length ? design.obstacles : [{ obstacle: '', response: '' }]);
  const [resources, setResources] = useState(design.resources ?? '');
  const [extrasOpen] = useState(() => design.obstacles.length > 0 || Boolean(design.resources?.trim()));
  const [protect, setProtect] = useState(() => protectNoteForEditor(design.protectNote));
  const [environment, setEnvironment] = useState(design.environmentAccepted);
  const [loadConfirmed, setLoadConfirmed] = useState(design.loadConfirmed);
  const [acknowledge, setAcknowledge] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [missing, setMissing] = useState(design.readiness.missing.filter((row) => row.step === 4 && row.code !== 'LOAD' && row.code !== 'PROTECT'));
  const [openKeys, setOpenKeys] = useState<Set<string>>(() => new Set(design.actions.filter((row) => !row.title.trim() || !row.doneWhen.trim()).map((row) => row.key)));

  function toggleOpen(key: string) {
    setOpenKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  useLeaveGuard(dirty && !busy);

  useEffect(() => {
    setActions(design.actions);
    setObstacles(design.obstacles.length ? design.obstacles : [{ obstacle: '', response: '' }]);
    setResources(design.resources ?? '');
    setProtect(protectNoteForEditor(design.protectNote));
    setEnvironment(design.environmentAccepted);
    setLoadConfirmed(design.loadConfirmed);
    setMissing(design.readiness.missing.filter((row) => row.step === 4 && row.code !== 'LOAD' && row.code !== 'PROTECT'));
    setDirty(false);
    setAcknowledge(false);
  }, [design.version, design.planId]);

  function update(next: DesignAction[]) {
    setActions(next);
    setLoadConfirmed(false);
    setDirty(true);
  }

  const byWeek = weeklyLoad(actions, horizon);
  const maxWeekly = Math.max(0, ...byWeek);
  const demanding = maxWeekly > 300 || actions.length > 3;
  const combined = maxWeekly + design.context.otherActiveMinutes;
  const usesTemplateMinimum = actions.some((row) => row.source.kind === 'TEMPLATE');
  const flaggedKeys = new Set(missing.flatMap((row) => (row.actionKey ? [row.actionKey] : [])));

  async function save(advance: boolean) {
    const token = getAccessToken();
    if (!token) return;
    setBusy(true);
    setError(null);
    setSaveFailed(false);
    try {
      const view = await patchDesign(token, design.territory, design.planId, {
        section: 'actions',
        actions: actionsForSave(actions),
        obstacles: obstacles.filter((row) => row.obstacle.trim() || row.response.trim()),
        resources: resources.trim() || null,
        protectNote: protect.trim() || null,
        loadConfirmed,
        environmentAccepted: environment,
        acknowledgeObjective: acknowledge,
      });
      setDirty(false);
      setActions(view.actions);
      const blocking = view.readiness.missing.filter((row) => row.step <= 4);
      setMissing(blocking.filter((row) => row.step === 4));
      setOpenKeys(new Set(blocking.flatMap((row) => (row.actionKey ? [row.actionKey] : []))));
      if (!advance) {
        onSaved(view);
        return;
      }
      if (blocking.length) {
        const step4 = blocking.filter((row) => row.step <= 4);
        setMissing(step4.filter((row) => row.step === 4));
        const elsewhere = blocking.filter((row) => row.step > 4);
        setError(elsewhere.length ? `Antes de seguir: ${elsewhere.map((row) => row.message).join(' ')}` : null);
        onSaved(view);
        const anchor = step4.some((row) => row.code === 'LOAD')
          ? 'mk-dp-load'
          : step4.some((row) => row.code === 'PROTECT' || row.code === 'MINIMUM_PROTECT_CONFIRM')
            ? 'mk-dp-protect'
            : null;
        if (anchor) document.getElementById(anchor)?.focus();
        return;
      }
      onSaved(view, 5);
    } catch (err) {
      setSaveFailed(true);
      setError(designSaveError(err));
      window.requestAnimationFrame(() => document.getElementById('design-save-error')?.focus());
    } finally {
      setBusy(false);
    }
  }

  const otherMissing = missing.filter((row) => row.code !== 'LOAD' && row.code !== 'PROTECT' && row.code !== 'MINIMUM_PROTECT_CONFIRM');

  return (
    <div className="mk-ds-proposal">
      <div>
        <h2 className="mk-ds-question">¿Qué vas a hacer?</h2>
        <p className="mk-ds-help">Puedes cambiarlas, quitarlas o sumar otras.</p>
      </div>

      <DesignStepContext design={design} showResult />

      {design.stale ? (
        <section className={cn(cardClassName({ tone: 'raised', padded: true }), styles.section)} aria-live="polite">
          <p className={styles.title}>Cambiaste el resultado después de armar las acciones.</p>
          <p className={styles.meta}>Mira si siguen sirviendo. No borramos nada.</p>
          <CheckboxField
            checked={acknowledge}
            onCheckedChange={(checked) => { setAcknowledge(checked); setDirty(true); }}
            label="Siguen sirviendo para este resultado"
          />
        </section>
      ) : null}

      {usesTemplateMinimum && design.context.modifiers.suggestMinimum ? <p className="mk-ds-need">{design.context.modifiers.suggestMinimum.because}</p> : null}

      <div id="mk-dp-actions-head" className={styles.actionsBar}>
        <h3 className={styles.sectionTitle}>Mis acciones</h3>
        <Button
          variant="ghost"
          className={styles.addBtn}
          disabled={actions.length >= MAX_ACTIONS}
          onClick={() => {
            const fresh = { ...emptyAction(horizon), key: `tmp-${Date.now()}` };
            update([...actions, fresh]);
            setOpenKeys((current) => new Set(current).add(fresh.key));
          }}
        >
          <Plus size={16} aria-hidden="true" />
          Añadir
        </Button>
      </div>

      {actions.map((action, index) => (
        <ActionEditor
          key={action.key}
          action={action}
          index={index}
          count={actions.length}
          horizon={horizon}
          template={template}
          marks={design.context.marks}
          restricted={design.safety.restricted.find((row) => row.actionKey === action.key)?.reason ?? null}
          flagged={flaggedKeys.has(action.key)}
          open={openKeys.has(action.key)}
          onToggle={() => toggleOpen(action.key)}
          onChange={(next) => update(actions.map((row, i) => (i === index ? next : row)))}
          onMove={(to) => update(moveItem(actions, index, to))}
          onRemove={() => update(actions.filter((_, i) => i !== index))}
        />
      ))}
      {actions.length >= MAX_ACTIONS ? <p className="mk-ds-need">Hasta seis acciones. Con menos suele alcanzar.</p> : null}

      <section className={cn(cardClassName({ padded: true }), styles.section)} aria-labelledby="mk-dp-load" tabIndex={-1}>
        <h3 id="mk-dp-load" className={styles.dedicationLabel}>Dedicación semanal estimada</h3>
        <p className={styles.dedicationValue}>
          {loadLine(byWeek, { substantiveActionCount: substantiveActionCount(actions) })}
        </p>
        {planHasTriggerActions(actions) ? (
          <p className="mk-ds-help">{TRIGGER_LOAD_NOTE}</p>
        ) : null}
        {design.context.otherActiveMinutes > 0 ? <p className={styles.meta}>Total declarado entre tus planes: {combined} min por semana.</p> : null}
        {demanding ? <p className="mk-ds-need">Es exigente. Puedes empezar con menos.</p> : null}
        <div className={styles.dedicationCheck} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <CheckboxField
            checked={loadConfirmed}
            onCheckedChange={(checked) => { setLoadConfirmed(checked); setDirty(true); }}
            label="Sí, puedo dedicar este tiempo"
          />
          {!loadConfirmed && actions.length > 0 ? (
            <Button
              variant="ghost"
              onClick={() => {
                const firstKey = actions[0]?.key;
                if (firstKey) setOpenKeys((prev) => new Set(prev).add(firstKey));
                document.getElementById('mk-dp-actions-head')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            >
              Necesito ajustar las acciones
            </Button>
          ) : null}
        </div>
        {missing.filter((row) => row.code === 'LOAD').map((row) => (
          <p key={row.code} className={styles.error} role="alert">{row.message}</p>
        ))}
      </section>

      <section className={cn(cardClassName({ padded: true }), styles.section)} aria-labelledby="mk-dp-protect" tabIndex={-1}>
        <div className={styles.careHeader}>
          <span className={styles.careIcon} aria-hidden="true">
            <MkIcon concept="tool.cuidado" size={18} />
          </span>
          <h3 id="mk-dp-protect" className={styles.sectionTitle}>¿Hay algo que necesites tener en cuenta?</h3>
        </div>
        <TextAreaField
          label="Anota si este plan requiere algún cuidado especial (sueño, salud, familia o un límite personal)."
          rows={2}
          maxLength={500}
          value={isNothingToProtect(protect) ? '' : protect}
          disabled={isNothingToProtect(protect)}
          placeholder="El sueño, la familia, un límite de salud."
          onChange={(event) => { setProtect(event.target.value); setDirty(true); }}
        />
        <CheckboxField
          checked={isNothingToProtect(protect)}
          onCheckedChange={(checked) => { setProtect(checked ? NOTHING_TO_PROTECT : ''); setDirty(true); }}
          label="No identifico nada especial por ahora"
        />
        {missing.filter((row) => row.code === 'PROTECT' || row.code === 'MINIMUM_PROTECT_CONFIRM').map((row) => (
          <p key={row.code} className={styles.error} role="alert">{row.message}</p>
        ))}
        {design.context.modifiers.environmentAlternative ? (
          <CheckboxField
            checked={environment}
            onCheckedChange={(checked) => { setEnvironment(checked); setDirty(true); }}
            label={design.context.modifiers.environmentAlternative.text}
          />
        ) : null}
      </section>

      <details className="mk-dp-context" open={extrasOpen || undefined}>
        <summary className="mk-dp-context__title">Para los días difíciles (opcional)</summary>
        {obstacles.map((row, index) => (
          <div key={index} className={styles.row}>
            <TextField
              label="Si…"
              value={row.obstacle}
              maxLength={300}
              placeholder="Ej.: llego cansado del trabajo"
              onChange={(event) => { setObstacles(obstacles.map((item, i) => (i === index ? { ...item, obstacle: event.target.value } : item))); setDirty(true); }}
            />
            <TextField
              label="entonces…"
              value={row.response}
              maxLength={300}
              placeholder="Ej.: hago el paso mínimo"
              onChange={(event) => { setObstacles(obstacles.map((item, i) => (i === index ? { ...item, response: event.target.value } : item))); setDirty(true); }}
            />
          </div>
        ))}
        {obstacles.length < MAX_OBSTACLES ? (
          <Button onClick={() => setObstacles([...obstacles, { obstacle: '', response: '' }])}>
            <Plus size={18} aria-hidden="true" />
            Sumar otro
          </Button>
        ) : null}
        <TextField
          label="Qué tener a mano"
          value={resources}
          maxLength={500}
          placeholder="Ej.: las zapatillas listas, la planilla abierta"
          onChange={(event) => { setResources(event.target.value); setDirty(true); }}
        />
      </details>

      {otherMissing.length ? (
        <ul className={styles.missing} aria-label="Falta completar">
          {otherMissing.map((row) => <li key={`${row.code}-${row.actionKey ?? ''}`}>{row.message}</li>)}
        </ul>
      ) : null}
      {saveFailed && error ? <p id="design-save-error" className={styles.error} role="alert" tabIndex={-1}>{error}</p> : error ? <p className={styles.error} role="alert">{error}</p> : null}
      <div className="mk-ds-foot mk-ds-foot--after-content">
        {!actions.length ? (
          <p className="mk-ds-foot__hint">Agrega al menos una acción para revisar el plan.</p>
        ) : !loadConfirmed ? (
          <p className="mk-ds-foot__hint">Confirma si puedes dedicar este tiempo antes de avanzar.</p>
        ) : !protect.trim() ? (
          <p className="mk-ds-foot__hint">Indica si hay algo que debas tener en cuenta antes de avanzar.</p>
        ) : null}
        {dirty ? (
          <Button disabled={busy} onClick={() => void save(false)}>Guardar borrador</Button>
        ) : null}
        <Button variant="primary" size="lg" block loading={busy} loadingLabel="Guardando…" disabled={!actions.length} onClick={() => void save(true)}>
          {saveFailed ? 'Reintentar' : 'Revisar el plan'}
        </Button>
      </div>
    </div>
  );
}
