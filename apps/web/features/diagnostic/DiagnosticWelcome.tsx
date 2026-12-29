'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { ReviewVersionNote } from '@/components/app-shell/ReviewVersionNote';
import { Logo } from '@/components/logo';
import {
  apiDiagnosticStart,
  apiDiagnosticState,
  apiDiagnosticWelcomeSeen,
} from '@/lib/api';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { routeDiagnosticFromState, settleModuleOutro } from '@/lib/diagnostic-continue';
import { questionnaireStageLabel, ProgressRail } from './ProgressRail';
import { PlayerStage } from './PlayerStage';
import { QuestionnaireLoad } from './QuestionnaireLoad';
import { introStaggerContainer, introStaggerItem } from './diagnostic-motion';
import read from './QuestionnaireRead.module.css';

export function DiagnosticWelcome() {
  const router = useRouter();
  const { status, refresh } = useAuthSession();
  const reduced = useReducedMotion();
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [passIndex, setPassIndex] = useState(0);
  const [passTotal, setPassTotal] = useState<number | null>(null);

  useEffect(() => {
    if (status !== 'authenticated') return;
    const token = getAccessToken();
    if (!token) {
      setReady(true);
      return;
    }

    apiDiagnosticState(token)
      .then(async (state) => {
        if (!state.sessionState.showWelcomeScreen) {
          let settled = state;
          try {
            settled = await settleModuleOutro(token, state);
          } catch {
            settled = state;
          }
          routeDiagnosticFromState(settled, router, 'push');
          return;
        }
        setPassIndex(state.sessionState.passSettledCount ?? 0);
        setPassTotal(state.sessionState.passQuestionCount ?? null);
        setReady(true);
      })
      .catch(() => setReady(true));
  }, [status, router]);

  async function handleStart() {
    const token = getAccessToken();
    if (!token || status === 'guest') {
      router.push('/login');
      return;
    }
    if (loading) return;

    setLoading(true);
    setError(null);
    try {
      await apiDiagnosticWelcomeSeen(token);
      await refresh({ force: true });
      let state = await apiDiagnosticStart(token);
      if (state.sessionState.showWelcomeScreen) {
        await apiDiagnosticWelcomeSeen(token);
        state = await apiDiagnosticState(token);
      }
      try {
        state = await settleModuleOutro(token, state);
      } catch {
        // The outro route retries the same step.
      }
      routeDiagnosticFromState(state, router, 'push');
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'No se pudo iniciar el diagnóstico. Intenta de nuevo en unos segundos.',
      );
      setLoading(false);
    }
  }

  return (
    <PlayerStage
      bodyAlign="center"
      header={(
        <ProgressRail
          pct={0}
          passIndex={passIndex}
          passTotal={passTotal}
          contextLabel={questionnaireStageLabel(null)}
          exitLabel="Salir"
          exitDisabled={loading}
          onExit={() => router.push('/explorar')}
        />
      )}
      primary={{
        label: loading ? 'Preparando…' : 'Comenzar cuestionario',
        onClick: handleStart,
        disabled: !ready || loading,
      }}
    >
      {!ready ? (
        <QuestionnaireLoad />
      ) : (
        <motion.div
          className={read.depthIntro}
          variants={reduced ? undefined : introStaggerContainer}
          initial={reduced ? false : 'hidden'}
          animate={reduced ? undefined : 'show'}
        >
          <motion.div variants={reduced ? undefined : introStaggerItem}>
            <Logo href="/panel" size="sm" mark="brand" markOnly />
          </motion.div>
          <motion.h1 className={read.depthTitle} variants={reduced ? undefined : introStaggerItem}>
            El punto de partida
          </motion.h1>
          <motion.p className={read.depthEpigraph} variants={reduced ? undefined : introStaggerItem}>
            Empieza por mirar cómo estás hoy.
          </motion.p>
          <motion.p className={read.depthCopy} variants={reduced ? undefined : introStaggerItem}>
            Estas preguntas te ayudarán a revisar tus decisiones, tus hábitos y tu entorno para reconocer qué está funcionando y qué necesita atención.
          </motion.p>
          <motion.p className={read.depthCopy} variants={reduced ? undefined : introStaggerItem}>
            Responde según tu situación actual, aunque sea distinta de la que te gustaría tener.
          </motion.p>
          <motion.p className={read.depthCaption} variants={reduced ? undefined : introStaggerItem}>
            Puedes guardar y salir. Al volver, continúas desde la última respuesta guardada.
          </motion.p>
          <ReviewVersionNote />
          {error ? <p className={read.error} role="alert">{error}</p> : null}
        </motion.div>
      )}
    </PlayerStage>
  );
}
