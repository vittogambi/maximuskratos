'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import {
  currentHandoffAccountId,
  writeDirectionExploreHandoff,
} from '@/lib/direction-explore-handoff';
import type { ExperimentContext, IkigaiResult } from '@/lib/ikigai-api';
import styles from './ResultNextActions.module.css';

type Hypothesis = IkigaiResult['hypotheses'][number];

type Props = {
  sessionId?: string;
  sessionOwned: boolean;
  isMember: boolean;
  hypotheses: Hypothesis[];
  chosenId: string | null;
  onChoose: (id: string) => void;
  experiment: ExperimentContext;
  persisted: boolean;
  onTryExperiment?: () => void;
};

function matchingExperiment(experiment: ExperimentContext, hypothesisId: string | null) {
  if (experiment.state === 'NONE' || !hypothesisId) return null;
  const row = experiment.experiment;
  if (!row.hypothesisId || row.hypothesisId !== hypothesisId) return null;
  return { state: experiment.state, experiment: row };
}

export function ResultNextActions({
  sessionId,
  sessionOwned,
  isMember,
  hypotheses,
  chosenId,
  onChoose,
  experiment,
  persisted,
  onTryExperiment,
}: Props) {
  const router = useRouter();
  const { user } = useAuthSession();
  const [writeError, setWriteError] = useState<string | null>(null);
  const chosen = hypotheses.find((row) => row.id === chosenId) ?? null;
  const usable = hypotheses.filter((row) => row.text.trim());
  const matched = matchingExperiment(experiment, chosen?.id ?? null);

  function writeHandoff(destination: 'DIRECTION' | 'DESIGN'): boolean {
    if (!chosen || !sessionId || !sessionOwned) return false;
    const accountId = user?.id ?? currentHandoffAccountId();
    if (!accountId) return false;
    const conclusion = chosen.text.trim();
    const current = matched?.state === 'CURRENT' ? matched.experiment : null;
    return writeDirectionExploreHandoff(
      {
        statement: conclusion,
        desiredChange: current?.focus?.trim() || null,
        trialWhat: current?.action?.trim() || undefined,
        trialDiscover: current?.focus?.trim() || undefined,
        trialObserve: current?.signal?.trim() || undefined,
        sourceKind: 'IKIGAI',
        sourceLabel: 'Tu conclusión de IKIGAI',
        sourceHref: `/ikigai/s/${sessionId}/resultado`,
        sourceExcerpt: conclusion,
        origin: { kind: 'IKIGAI_SESSION', sourceId: sessionId },
        userId: accountId,
        sessionId,
        hypothesisId: chosen.id,
      },
      destination,
    );
  }

  if (!isMember) {
    return (
      <section className="ik-rsec" aria-label="Continuar">
        <h2>Continuar</h2>
        <p className="ik-rsec__lead">
          {persisted
            ? 'Este resultado queda en esta exploración. Puedes volver más adelante desde este dispositivo.'
            : 'Puedes volver a explorar cuando quieras.'}
        </p>
        <div className={styles.actions}>
          <ButtonLink href="/ikigai/empezar" variant="secondary" block>
            Ver más adelante
          </ButtonLink>
          <ButtonLink href="/acceso" variant="ghost" block>
            Quiero seguir trabajando esto
          </ButtonLink>
        </div>
      </section>
    );
  }

  if (!sessionOwned) {
    return (
      <section className="ik-rsec" aria-label="Continuar">
        <h2>Continuar</h2>
        <p className="ik-rsec__lead">
          Esta exploración todavía no está en tu cuenta. Puedes guardarla desde tus exploraciones si corresponde.
        </p>
        <div className={styles.actions}>
          <ButtonLink href="/ikigai/empezar" variant="secondary" block>
            Ir a mis exploraciones
          </ButtonLink>
          <ButtonLink href="/explorar" variant="ghost" block>
            Volver a Mi vida
          </ButtonLink>
        </div>
      </section>
    );
  }

  if (usable.length === 0) {
    return (
      <section className="ik-rsec" aria-label="Continuar">
        <h2>Continuar</h2>
        <p className="ik-rsec__lead">Todavía no hay una conclusión propia para llevar a tu dirección o a un diseño.</p>
        <div className={styles.actions}>
          <ButtonLink href="/explorar" variant="secondary" block>
            Volver a Mi vida
          </ButtonLink>
        </div>
      </section>
    );
  }

  return (
    <section className="ik-rsec" aria-label="Qué puedes hacer ahora">
      <h2>Qué puedes hacer ahora</h2>
      {usable.length > 1 ? (
        <div className={styles.choice}>
          <p className="ik-rsec__lead">Elige la conclusión que quieres usar. El resultado original no cambia.</p>
          <ChoiceGroup
            value={chosenId}
            onValueChange={onChoose}
            aria-label="Conclusión para continuar"
          >
            {usable.map((row) => (
              <ChoiceOption key={row.id} value={row.id} title={row.text} />
            ))}
          </ChoiceGroup>
        </div>
      ) : chosen ? (
        <p className={styles.leadQuote}>«{chosen.text}»</p>
      ) : null}

      {matched ? (
        <p className="ik-hint">
          {matched.state === 'CURRENT'
            ? 'Tienes un experimento vigente para esta conclusión. Puedes consultarlo o editarlo más abajo.'
            : 'El experimento de esta conclusión necesita revisión. No se usará como si estuviera vigente.'}
        </p>
      ) : experiment.state !== 'NONE' && chosen && experiment.experiment.hypothesisId && experiment.experiment.hypothesisId !== chosen.id ? (
        <p className="ik-hint">Hay un experimento guardado para otra conclusión. No se aplica a la que elegiste.</p>
      ) : null}

      <div className={styles.actions}>
        {writeError ? <p className="ik-warn" role="alert">{writeError}</p> : null}
        <Button
          variant="primary"
          size="lg"
          block
          disabled={!chosen}
          onClick={() => {
            if (!writeHandoff('DIRECTION')) {
              setWriteError('No pudimos preparar esta conclusión. Inténtalo nuevamente.');
              return;
            }
            setWriteError(null);
            router.push('/proposito');
          }}
        >
          Incorporar a mi dirección
        </Button>
        <Button
          variant="secondary"
          block
          disabled={!chosen}
          onClick={() => {
            if (!writeHandoff('DESIGN')) {
              setWriteError('No pudimos preparar esta conclusión. Inténtalo nuevamente.');
              return;
            }
            setWriteError(null);
            router.push('/disenar');
          }}
        >
          Diseñar un cambio
        </Button>
        {onTryExperiment && chosen && (!matched || matched.state === 'NEEDS_REVIEW') ? (
          <Button variant="secondary" block onClick={onTryExperiment}>
            {matched?.state === 'NEEDS_REVIEW' ? 'Revisar el experimento' : 'Probar un experimento'}
          </Button>
        ) : null}
        {matched?.state === 'CURRENT' && onTryExperiment ? (
          <Button variant="secondary" block onClick={onTryExperiment}>
            Consultar el experimento
          </Button>
        ) : null}
        <ButtonLink href="/explorar" variant="ghost" block>
          Volver a Mi vida
        </ButtonLink>
        {persisted ? (
          <p className={styles.note}>Puedes consultar este resultado más adelante desde tus exploraciones.</p>
        ) : null}
      </div>
    </section>
  );
}
