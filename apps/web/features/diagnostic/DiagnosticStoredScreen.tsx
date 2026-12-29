'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { BookOpen, ChevronRight, Compass, Minus, Plus, Target } from 'lucide-react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  apiDiagnosticDeclaredResponses,
  apiDiagnosticState,
  type DeclaredResponseModule,
} from '@/lib/api';
import { countDeclaredAnswers, filterDeclaredModules } from '@/lib/declared-response-search';
import { DeclaredModulesToolbar } from './DeclaredModulesToolbar';
import { DeclaredAnswerRead } from './DeclaredAnswerRead';
import { DeclaredAnswersReview } from './DeclaredAnswersReview';
import { fetchMemberIntelligence, type MemberIntelligenceView } from '@/lib/journey-api';
import { ButtonLink } from '@/components/ui/Button';
import { MkIcon, knownTerritoryIdentity, territoryIdentity } from '@/components/ui/MkIcon';
import { SHOW_GENERAL_ALIGNMENT } from '@/lib/product-phase';
import { PlayerStage } from './PlayerStage';
import { ProgressRail, questionnaireStageLabel } from './ProgressRail';
import read from './QuestionnaireRead.module.css';
import styles from './DiagnosticStoredScreen.module.css';

/**
 * Stored-answers synthesis screen after the questionnaire completes.
 * Groups exact declared answers by original catalog module with provenance and original scale anchors.
 * Strictly separates declared answers from methodological readings (zero invented scores or insights).
 */
export function DiagnosticStoredScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const territoryFilter = searchParams.get('territorio')?.trim() || null;
  const reviewMode = searchParams.get('vista') === 'respuestas';
  const filteredTerritory = knownTerritoryIdentity(territoryFilter);
  const [intel, setIntel] = useState<MemberIntelligenceView | null>(null);
  const [modules, setModules] = useState<DeclaredResponseModule[]>([]);
  const [totalDeclared, setTotalDeclared] = useState<number>(0);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [passIndex, setPassIndex] = useState<number | null>(null);
  const [passTotal, setPassTotal] = useState<number | null>(null);
  const [passComplete, setPassComplete] = useState(false);
  const [passLabel, setPassLabel] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (reviewMode) return;
    const token = getAccessToken();
    if (!token) return;
    let active = true;
    Promise.all([
      fetchMemberIntelligence(token).catch(() => null),
      apiDiagnosticDeclaredResponses(token, territoryFilter ?? undefined).catch(() => null),
      apiDiagnosticState(token, territoryFilter ? { territory: territoryFilter } : undefined).catch(() => null),
    ]).then(([view, resp, state]) => {
      if (!active) return;
      if (view) setIntel(view);
      if (resp && resp.modules.length > 0) {
        setModules(resp.modules);
        setTotalDeclared(resp.totalAnswered);
        setExpanded({ [resp.modules[0].moduleSlug]: true });
      }
      if (state) {
        const settled = state.sessionState.passSettledCount ?? 0;
        const total = state.sessionState.passQuestionCount ?? 0;
        setPassIndex(settled);
        setPassTotal(total > 0 ? total : null);
        setPassComplete(state.nextStep.type === 'diagnostic_complete' || (total > 0 && settled >= total));
        setPassLabel(
          knownTerritoryIdentity(state.sessionState.focusTerritory ?? null)?.label
            ?? (state.sessionState.personalDepth ? 'Exploración personal' : null)
            ?? filteredTerritory?.label
            ?? null,
        );
      } else if (filteredTerritory && view) {
        const row = view.territories.find((item) => item.territory === filteredTerritory.code);
        if (row) {
          setPassIndex(row.coverage.settled);
          setPassTotal(row.coverage.required);
          setPassComplete(row.coverage.required > 0 && row.coverage.settled >= row.coverage.required);
          setPassLabel(filteredTerritory.label);
        }
      }
    });
    return () => {
      active = false;
    };
  }, [territoryFilter, reviewMode]);

  const answeredTerritories = (intel?.territories ?? []).filter((t) => t.coverage.settled > 0);
  const totalSettled =
    totalDeclared > 0
      ? totalDeclared
      : answeredTerritories.reduce((sum, t) => sum + t.coverage.settled, 0);
  const alignmentVal = intel?.alignment?.general;

  const totalAnswers = useMemo(() => countDeclaredAnswers(modules), [modules]);
  const visibleModules = useMemo(
    () => filterDeclaredModules(modules, searchQuery),
    [modules, searchQuery],
  );
  const visibleCount = useMemo(() => countDeclaredAnswers(visibleModules), [visibleModules]);
  const showModuleTools = modules.length > 0 && (totalAnswers >= 5 || modules.length > 1);

  useEffect(() => {
    const query = searchQuery.trim();
    if (!query || visibleModules.length === 0) return;
    setExpanded((prev) => {
      const next = { ...prev };
      visibleModules.forEach((mod) => {
        next[mod.moduleSlug] = true;
      });
      return next;
    });
  }, [searchQuery, visibleModules]);

  function toggleModule(slug: string) {
    setExpanded((prev) => ({ ...prev, [slug]: !prev[slug] }));
  }

  function expandAllModules() {
    setExpanded(Object.fromEntries(modules.map((mod) => [mod.moduleSlug, true])));
  }

  function collapseAllModules() {
    setExpanded(Object.fromEntries(modules.map((mod) => [mod.moduleSlug, false])));
  }

  if (reviewMode) return <DeclaredAnswersReview />;

  return (
    <PlayerStage
      header={passTotal ? (
        <ProgressRail
          pct={(passIndex ?? 0) / passTotal * 100}
          passIndex={passIndex}
          passTotal={passTotal}
          contextLabel={passLabel ?? questionnaireStageLabel(null)}
          variant={passComplete ? 'outro' : 'default'}
          moduleTitle="Tus respuestas"
        />
      ) : null}
      primary={{
        label: 'Ir al inicio',
        onClick: () => router.push('/panel'),
      }}
    >
        <div className={read.frame}>
          <p className={read.kicker}>Tus respuestas</p>
          <h1 className={read.title}>
            {filteredTerritory ? `Respuestas en ${filteredTerritory.label}` : 'Una mirada a lo que has compartido.'}
          </h1>
          <p className={read.text}>
            {filteredTerritory
              ? 'Revisión completa de lo que declaraste en este ámbito, agrupada por módulo del cuestionario.'
              : 'Tus respuestas reflejan cómo te reconoces en este momento.'}
          </p>
          {filteredTerritory ? (
            <p className={styles.sub}>
              <Link href={`/ambito/${encodeURIComponent(territoryFilter!)}`} className={styles.originLink}>
                Volver al ámbito {filteredTerritory.label} →
              </Link>
            </p>
          ) : null}

          {totalSettled > 0 ? (
            <section className={styles.summary} aria-label="Resumen de respuestas registradas">
              <p className={styles.summaryNum}>{totalSettled}</p>
              <p className={styles.headline}>
                {totalSettled === 1 ? 'Respuesta registrada' : 'Respuestas registradas'}
              </p>
              <p className={styles.sub}>
                {answeredTerritories.length === 1
                  ? `Exploración de ${answeredTerritories[0].label}`
                  : answeredTerritories.length > 1
                    ? answeredTerritories.map((t) => t.label).join(', ')
                    : 'Guardadas en tu perfil'}
              </p>
            </section>
          ) : null}

          {answeredTerritories.length > 0 ? (
            <section className={styles.card} aria-label="Cobertura por ámbito">
              <p className={styles.eyebrow}>Procedencia por ámbito</p>
              <ul className={styles.territoryList}>
                {answeredTerritories.map((row) => {
                  const identity = territoryIdentity(row.territory);
                  return (
                    <li key={row.territory} className={styles.territoryRow}>
                      <span style={{ color: identity.color, display: 'inline-flex' }} aria-hidden="true">
                        <MkIcon concept={identity.concept} size={16} />
                      </span>
                      <span className={styles.territoryName}>{row.label}</span>
                      <span className={styles.territoryCount}>
                        {row.coverage.settled} de {row.coverage.required}
                      </span>
                      <Link href={`/ambito/${row.territory}`} className={styles.originLink}>
                        Ver ámbito →
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {/* 2. Exact Declared Responses Grouped by Original Catalog Module */}
          {modules.length > 0 ? (
            <section aria-label="Tus respuestas por módulo">
              <h2 className={styles.sectionHead}>Tus respuestas por módulo</h2>
              {showModuleTools ? (
                <DeclaredModulesToolbar
                  query={searchQuery}
                  onQueryChange={setSearchQuery}
                  matchCount={visibleCount}
                  totalCount={totalAnswers}
                  showBulkToggle={modules.length > 1}
                  onExpandAll={expandAllModules}
                  onCollapseAll={collapseAllModules}
                  inputId="stored-declared-search"
                />
              ) : null}
              {visibleModules.length === 0 ? (
                <p className={styles.sub} role="status">
                  Ninguna respuesta coincide con «{searchQuery.trim()}». Prueba otra palabra o borra la búsqueda.
                </p>
              ) : null}
              {visibleModules.map((mod) => {
                const isOpen = Boolean(expanded[mod.moduleSlug]);
                return (
                  <div key={mod.moduleSlug} className={styles.moduleCard}>
                    <button
                      type="button"
                      className={styles.moduleToggle}
                      aria-expanded={isOpen}
                      onClick={() => toggleModule(mod.moduleSlug)}
                    >
                      <span className={styles.moduleTitle}>{mod.moduleTitle}</span>
                      <span className={styles.moduleMeta}>
                        <span>
                          {mod.items.length === 1 ? '1 pregunta' : `${mod.items.length} preguntas`}
                        </span>
                        {isOpen ? (
                          <Minus size={16} aria-hidden="true" />
                        ) : (
                          <Plus size={16} aria-hidden="true" />
                        )}
                      </span>
                    </button>

                    {isOpen ? (
                      <div className={styles.moduleBody}>
                        {mod.items.map((item) => (
                          <DeclaredAnswerRead key={item.questionId} item={item} />
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </section>
          ) : null}

          {/* 3. Global alignment reserved by DEC-03 when SHOW_GENERAL_ALIGNMENT is false */}
          {SHOW_GENERAL_ALIGNMENT ? (
            <section className={styles.card} aria-label="Tu lectura integral">
              <p className={styles.eyebrow}>Tu lectura integral</p>
              {alignmentVal != null ? (
                <>
                  <p className={styles.headline}>Alineación general: {Math.round(alignmentVal)} de 100</p>
                  <p className={styles.sub}>
                    Emitida con tus respuestas registradas en tu lectura general. No es un diagnóstico clínico ni una etiqueta permanente.
                  </p>
                </>
              ) : (
                <>
                  <p className={styles.headline}>Lectura integral aún no disponible</p>
                  <p className={styles.sub}>
                    Podrás consultar lo que has respondido en este módulo o en tus ámbitos aunque no completes otros.
                  </p>
                </>
              )}
            </section>
          ) : null}

          {/* 4. Next Connections */}
          <div className={styles.links}>
            {answeredTerritories[0] ? (
              <Link href={`/ambito/${answeredTerritories[0].territory}`} className={styles.linkRow}>
                <span className={styles.linkIcon}>
                  <BookOpen size={18} aria-hidden="true" />
                </span>
                <span>
                  <strong className={styles.linkTitle}>Volver a {answeredTerritories[0].label}</strong>
                  <small className={styles.linkHint}>Ver este ámbito con tus respuestas y planes.</small>
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </Link>
            ) : null}

            <Link href="/proposito" className={styles.linkRow}>
              <span className={styles.linkIcon}>
                <Compass size={18} aria-hidden="true" />
              </span>
              <span>
                <strong className={styles.linkTitle}>Mi dirección</strong>
                <small className={styles.linkHint}>Escribe hacia dónde orientas tus decisiones.</small>
              </span>
              <ChevronRight size={16} aria-hidden="true" />
            </Link>

            <Link
              href={answeredTerritories.length === 1 ? `/disenar?territorio=${answeredTerritories[0].territory}` : '/disenar'}
              className={styles.linkRow}
            >
              <span className={styles.linkIcon}>
                <Target size={18} aria-hidden="true" />
              </span>
              <span>
                <strong className={styles.linkTitle}>Diseñar un cambio</strong>
                <small className={styles.linkHint}>Si ya sabes qué quieres trabajar, arma un plan concreto.</small>
              </span>
              <ChevronRight size={16} aria-hidden="true" />
            </Link>
          </div>

        </div>
    </PlayerStage>
  );
}
