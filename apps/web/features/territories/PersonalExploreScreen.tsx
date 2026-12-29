'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { MkIcon } from '@/components/ui/MkIcon';
import { MemberLoading } from '@/components/member/MemberState';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { apiDiagnosticProgress, apiDiagnosticStart, type ModuleProgressDto } from '@/lib/api';
import {
  DiagnosticReadError,
  questionnaireCtaLabel,
  readGeneralQuestionnaireStatus,
  type GeneralQuestionnaireStatus,
} from '@/lib/diagnostic-general-state';
import { openPersonalQuestionnaireModule } from '@/lib/personal-questionnaire-open';
import {
  PERSONAL_EXPLORE_DESCRIPTIVE,
  PERSONAL_EXPLORE_TOPICS,
  topicProgressFor,
} from './personal-explore-topics';
import styles from './PersonalExplore.module.css';

export function PersonalExploreScreen() {
  const router = useRouter();
  const [status, setStatus] = useState<GeneralQuestionnaireStatus | null>(null);
  const [modules, setModules] = useState<ModuleProgressDto[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const token = getAccessToken();
    if (!token) {
      setError('Inicia sesión para abrir el cuestionario.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [, next, progress] = await Promise.all([
        apiDiagnosticStart(token, { general: true }).catch(() => null),
        readGeneralQuestionnaireStatus(token),
        apiDiagnosticProgress(token).catch(() => null),
      ]);
      setStatus(next);
      setModules(progress?.modules ?? null);
    } catch (err) {
      setStatus(null);
      setModules(null);
      if (err instanceof DiagnosticReadError && err.status === 401) {
        router.replace('/login');
        return;
      }
      setError('No pudimos consultar el cuestionario. Inténtalo nuevamente.');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  const topics = useMemo(
    () => PERSONAL_EXPLORE_TOPICS.map((topic) => ({ topic, progress: topicProgressFor(topic, modules ?? undefined) })),
    [modules],
  );

  async function openTopic(moduleSlug: string | null, topicId: string) {
    const token = getAccessToken();
    if (!token || !moduleSlug) return;
    setOpenError(null);
    setOpening(topicId);
    try {
      await openPersonalQuestionnaireModule(token, moduleSlug, router);
    } catch {
      setOpenError('No pudimos abrir esta parte del cuestionario. Inténtalo nuevamente.');
      setOpening(null);
    }
  }

  if (opening) {
    return <MemberLoading label="Abriendo el cuestionario" />;
  }

  return (
    <div className={`mk-mx-wrap ${styles.page}`} data-mk-page="personal-explore">
      <div className={styles.backRow}>
        <ButtonLink href="/explorar" variant="secondary" className={styles.backBtn}>
          <ChevronLeft size={18} aria-hidden="true" />
          Mi vida
        </ButtonLink>
      </div>

      <header className={styles.hero}>
        <span className={styles.heroIcon} aria-hidden="true">
          <MkIcon concept="tool.exploracion" size={28} />
        </span>
        <div className={styles.heroCopy}>
          <h1 className={styles.pageTitle}>Exploración personal</h1>
          <p className={styles.pageLead}>Reflexiona sobre tu historia, lo que te define y lo que quieres construir.</p>
        </div>
      </header>

      <section className={styles.card} aria-labelledby="mk-full-questionnaire-title">
        <h2 id="mk-full-questionnaire-title" className={styles.cardTitle}>
          Cuestionario completo
        </h2>
        <p className={styles.cardLead}>Incluye otras preguntas además de las de los cuatro ámbitos.</p>

        <ul className={styles.topicList}>
          {topics.map(({ topic, progress }) => (
            <li key={topic.id}>
              <button
                type="button"
                className={styles.topicRow}
                data-kind={progress.kind}
                disabled={Boolean(opening) || progress.kind === 'locked'}
                onClick={() => void openTopic(progress.entryModule, topic.id)}
              >
                <span className={styles.topicIcon} aria-hidden="true">
                  <MkIcon concept={topic.icon} size={22} />
                </span>
                <span className={styles.topicCopy}>
                  <span className={styles.topicTitle}>{topic.label}</span>
                  <span className={styles.topicHint}>{topic.hint}</span>
                  <span className={styles.topicStatus}>{progress.statusLabel}</span>
                </span>
                <ChevronRight size={18} className={styles.topicChevron} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>

        <ul className={styles.descriptiveList} aria-label="Otras partes del cuestionario">
          {PERSONAL_EXPLORE_DESCRIPTIVE.map((item) => (
            <li key={item.slug}>
              <div className={styles.topicRowStatic}>
                <span className={styles.topicIcon} aria-hidden="true">
                  <MkIcon concept={item.icon} size={22} />
                </span>
                <span className={styles.topicCopy}>
                  <span className={styles.topicTitle}>{item.label}</span>
                  <span className={styles.topicHint}>{item.hint}</span>
                </span>
              </div>
            </li>
          ))}
        </ul>

        {loading ? (
          <p className={styles.status} role="status">
            Consultando el cuestionario…
          </p>
        ) : null}
        {error ? (
          <div className={styles.error} role="alert">
            <p>{error}</p>
            <Button variant="secondary" onClick={() => void load()}>
              Reintentar
            </Button>
          </div>
        ) : null}
        {openError ? (
          <p className={styles.openError} role="alert">
            {openError}
          </p>
        ) : null}
        {!loading && !error && status ? (
          <ButtonLink variant="primary" size="lg" block href="/diagnostico?alcance=general">
            {questionnaireCtaLabel(status)}
          </ButtonLink>
        ) : null}
      </section>

      <p className={styles.note}>Puedes avanzar a tu ritmo. Tus respuestas anteriores se conservan.</p>
      <Link href="/diagnostico/resultado?vista=respuestas" className={styles.row}>
        <span className={styles.icon} aria-hidden="true">
          <MkIcon concept="tool.proposito" size={22} />
        </span>
        <span className={styles.copy}>
          <span className={styles.rowTitle}>Lo que respondiste</span>
          <span className={styles.rowHint}>Tal como lo escribiste, para consultarlo cuando quieras.</span>
        </span>
        <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
      </Link>
    </div>
  );
}