'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLeaveGuard } from '@/components/app-shell/LeaveGuard';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { TextAreaField } from '@/components/ui/Field';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  consumeDirectionExploreHandoff,
  dismissDirectionExploreHandoff,
  type DirectionExploreHandoff,
} from '@/lib/direction-explore-handoff';
import {
  fetchDirection,
  saveDirection,
  type DirectionExplorationDraft,
  type DirectionMode,
  type MemberDirection,
} from '@/lib/journey-api';
import styles from './IkigaiDirectionIncorporate.module.css';

type IncorporateMode = 'add' | 'replace' | 'own';

type Props = {
  handoff: DirectionExploreHandoff;
  direction: MemberDirection;
  exploration: DirectionExplorationDraft | null;
  onCancel: () => void;
  onSaved: (notice: string) => void;
};

function combineAdd(current: string, idea: string): string {
  const left = current.trim();
  const right = idea.trim();
  if (!left) return right;
  if (!right) return left;
  if (left.includes(right)) return left;
  return `${left}\n\n${right}`;
}

export function IkigaiDirectionIncorporate({
  handoff,
  direction,
  exploration,
  onCancel,
  onSaved,
}: Props) {
  const conclusion = (handoff.sourceExcerpt || handoff.statement || '').trim();
  const currentStatement = (direction.statement ?? '').trim();
  const currentMode = direction.mode ?? 'UNKNOWN';
  const hasDirection = Boolean(currentStatement);
  const [how, setHow] = useState<IncorporateMode>(hasDirection ? 'add' : 'replace');
  const [preview, setPreview] = useState(() => (hasDirection ? combineAdd(currentStatement, conclusion) : conclusion));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<string | null>(null);
  const commandKeyRef = useRef<string | null>(null);
  const openedUpdatedAt = useRef(direction.updatedAt);
  const openedStatement = useRef(currentStatement);
  const dirty = preview.trim() !== currentStatement;
  useLeaveGuard(dirty && !busy);

  useEffect(() => {
    if (how === 'add') setPreview(combineAdd(currentStatement, conclusion));
    else if (how === 'replace') setPreview(conclusion);
  }, [how, currentStatement, conclusion]);

  const saveMode: DirectionMode = currentMode === 'CLEAR' ? 'CLEAR' : 'EXPLORE';
  const unchanged = preview.trim() === currentStatement && saveMode === (direction.mode ?? 'UNKNOWN');

  const modeLabel = useMemo(() => {
    if (currentMode === 'CLEAR') return 'Dirección vigente';
    if (currentMode === 'EXPLORE') return 'Dirección provisional';
    return 'Todavía no hay una dirección escrita';
  }, [currentMode]);

  async function confirm() {
    const token = getAccessToken();
    if (!token || busy) return;
    const next = preview.trim();
    if (!next) {
      setError('Escribe el texto que quieres conservar.');
      return;
    }
    if (unchanged) {
      setError('No hay un cambio para guardar.');
      return;
    }
    setBusy(true);
    setError(null);
    setConflict(null);
    try {
      const latest = await fetchDirection(token);
      const latestStatement = (latest.statement ?? '').trim();
      if (
        (latest.updatedAt && openedUpdatedAt.current && latest.updatedAt !== openedUpdatedAt.current)
        || latestStatement !== openedStatement.current
      ) {
        setConflict('Tu dirección cambió mientras revisabas esta incorporación. Vuelve a compararla antes de guardar.');
        return;
      }
      commandKeyRef.current = commandKeyRef.current ?? crypto.randomUUID();
      await saveDirection(token, {
        mode: saveMode,
        statement: next,
        desiredChange: latest.desiredChange ?? direction.desiredChange ?? null,
        commandKey: commandKeyRef.current,
      });
      consumeDirectionExploreHandoff('DIRECTION');
      onSaved(
        saveMode === 'CLEAR'
          ? 'Guardamos tu dirección. No se activó ningún plan.'
          : 'Guardamos esta idea como dirección provisional. No se activó ningún plan.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos guardar tu dirección. Inténtalo nuevamente.');
    } finally {
      setBusy(false);
    }
  }

  function cancel() {
    dismissDirectionExploreHandoff();
    onCancel();
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Desde mi IKIGAI</p>
        <h1 className={styles.title}>Incorporar a mi dirección</h1>
        <p className={styles.lead}>Revisa la conclusión y decide cómo quieres usarla. Nada se guarda hasta que confirmes.</p>
      </header>

      <section className={styles.block}>
        <h2>Conclusión elegida</h2>
        <p className={styles.quote}>«{conclusion}»</p>
      </section>

      <section className={styles.block}>
        <h2>Tu dirección actual</h2>
        <p className={styles.meta}>{modeLabel}</p>
        {currentStatement ? <p className={styles.quote}>«{currentStatement}»</p> : <p className={styles.meta}>Aún no escribiste una dirección.</p>}
        {direction.desiredChange?.trim() ? (
          <p className={styles.meta}>Cambio deseado: {direction.desiredChange.trim()}</p>
        ) : null}
        {exploration && exploration.step !== 'intro' ? (
          <p className={styles.meta}>Tienes un borrador de exploración. Esta incorporación no lo modifica.</p>
        ) : null}
      </section>

      {hasDirection ? (
        <section className={styles.block}>
          <h2>Cómo incorporarla</h2>
          <ChoiceGroup value={how} onValueChange={(value) => setHow(value as IncorporateMode)} aria-label="Cómo incorporar la conclusión">
            <ChoiceOption value="add" title="Añadir esta idea" description="Se conserva tu dirección y se agrega la conclusión." />
            <ChoiceOption value="replace" title="Utilizarla como nueva dirección" description="La conclusión reemplaza el texto actual. El cambio deseado se conserva." />
            <ChoiceOption value="own" title="Escribir mi propia versión" description="Partes de un texto editable y lo ajustas." />
          </ChoiceGroup>
        </section>
      ) : (
        <p className={styles.lead}>Puedes usar esta conclusión como punto de partida y editarla.</p>
      )}

      <section className={styles.block}>
        <h2>Vista previa</h2>
        <TextAreaField
          id="ikigai-direction-preview"
          label="Texto que se guardará"
          rows={5}
          grow
          value={preview}
          maxLength={1000}
          onChange={(event) => {
            setHow('own');
            setPreview(event.target.value);
          }}
        />
        <p className={styles.meta}>
          {saveMode === 'CLEAR'
            ? 'Se guardará como dirección vigente. El cambio deseado no se modifica.'
            : 'Se guardará como dirección provisional. No se confirma como dirección vigente.'}
        </p>
      </section>

      {conflict ? <p className={styles.error} role="alert">{conflict}</p> : null}
      {error ? <p className={styles.error} role="alert">{error}</p> : null}

      <div className={styles.footer}>
        <Button variant="primary" size="lg" block loading={busy} loadingLabel="Guardando…" disabled={!preview.trim() || unchanged} onClick={() => void confirm()}>
          Confirmar e incorporar
        </Button>
        <Button variant="ghost" block onClick={cancel}>
          Cancelar
        </Button>
        {handoff.sourceHref ? (
          <ButtonLink href={handoff.sourceHref} variant="ghost" block>
            Volver a IKIGAI
          </ButtonLink>
        ) : null}
      </div>
    </div>
  );
}

