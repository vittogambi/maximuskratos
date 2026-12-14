'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getAccessToken } from '@/lib/auth-storage';
import {
  fetchMemberIntelligence,
  JourneyApiError,
  recordReevaluationSnapshot,
  type MemberIntelligenceView,
} from '@/lib/journey-api';
import { MemberPage } from './MemberPage';
import { MemberError, MemberLoading } from './MemberState';
import { composeMasterProfile, type ComposedAction } from '@/lib/master-profile-compose';
import { ProfileHero } from './profile/ProfileHero';
import { ExplorationWidget } from './profile/ExplorationWidget';
import { PillarsOverview } from './profile/PillarsOverview';
import { TerritoryOverview } from './profile/TerritoryOverview';
import { PillarTerritoryMatrix } from './profile/PillarTerritoryMatrix';
import { DirectionSummary } from './profile/DirectionSummary';
import { ActiveChangesSummary } from './profile/ActiveChangesSummary';
import { Eye } from 'lucide-react';
import { MkMotionProvider, RevealBlock } from '@/components/motion/MkMotion';
import { LifeMandala, type TerritoryCode } from '@/components/member/visuals/MasteryArt';
import { ProfileEvolution } from './profile/ProfileEvolution';
import { ProfileMethodology } from './profile/ProfileMethodology';
import styles from './MasterProfileScreen.module.css';

const TERRITORY_SHORT: Record<string, string> = {
  MENTALIDAD: 'Mentalidad',
  RELACIONES: 'Relaciones',
  FINANZAS: 'Finanzas',
  SALUD_FISICA: 'Salud física',
};

function formatNaturalDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', year: 'numeric' }).format(dt);
}

function recentChangeCopy(data: MemberIntelligenceView): { body: string; href: string; label: string; changed: boolean } | null {
  const cuts = [...(data.territoryCuts ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const snaps = [...(data.reevaluation.snapshots ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const newestCut = cuts[0];
  const newestSnap = snaps[0];
  const cutIsNewer = Boolean(newestCut && (!newestSnap || newestCut.createdAt >= newestSnap.createdAt));
  if (cutIsNewer && newestCut) {
    const scope = TERRITORY_SHORT[newestCut.territory] ?? newestCut.territory;
    const count = newestCut.changes.length;
    if (count > 0) {
      return {
        body: `Actualizaste ${scope} el ${formatNaturalDate(newestCut.createdAt)} con ${count} respuesta${count === 1 ? '' : 's'} distinta${count === 1 ? '' : 's'}.`,
        href: '/memoria',
        label: 'Ver mi recorrido',
        changed: true,
      };
    }
    return {
      body: `Tu actualización de ${scope} del ${formatNaturalDate(newestCut.createdAt)} mantiene las mismas respuestas anteriores.`,
      href: '/memoria',
      label: 'Ver el registro',
      changed: false,
    };
  }
  if (newestSnap) {
    const previous = snaps.find((snap) => snap.id !== newestSnap.id && snap.territoryScope === newestSnap.territoryScope);
    if (previous && newestSnap.general != null && previous.general != null) {
      const sameCoverage =
        previous.completionPct === newestSnap.completionPct &&
        previous.general === newestSnap.general &&
        previous.eligible === newestSnap.eligible;
      if (!sameCoverage) {
        return {
          body: `Alineación ${Math.round(previous.general)} de 100 el ${formatNaturalDate(previous.createdAt)} y ${Math.round(newestSnap.general)} de 100 el ${formatNaturalDate(newestSnap.createdAt)}.`,
          href: '/memoria',
          label: 'Ver la comparación',
          changed: true,
        };
      }
    }
  }
  return null;
}

function intelligenceLoadError(err: unknown): string {
  if (err instanceof JourneyApiError) {
    if (err.status === 401) return 'Tu sesión venció. Vuelve a iniciar sesión para ver tu Perfil Maestro.';
    if (err.status === 429) return 'Hay demasiadas peticiones ahora. Espera un momento y vuelve a intentar.';
    if (err.status === 403) return err.message;
    if (err.status === 503 || err.status === 502) {
      return 'El servidor está saturado o en mantenimiento. Espera unos segundos y vuelve a intentar.';
    }
    if (err.status >= 500) {
      return 'El servidor no pudo armar tu Perfil Maestro ahora. Reintenta en unos segundos.';
    }
    if (err.message && !/exception|throttler|prisma/i.test(err.message) && err.message !== 'No se pudo guardar.') {
      return err.message;
    }
  }
  if (err instanceof Error) return err.message;
  return 'No pudimos cargar tu Perfil Maestro. Inténtalo nuevamente.';
}

export function MasterProfileScreen() {
  const [data, setData] = useState<MemberIntelligenceView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const attemptedLoadRef = useRef(false);
  const [savingCut, setSavingCut] = useState(false);
  const [cutMessage, setCutMessage] = useState<string | null>(null);
  const [cutError, setCutError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    const token = getAccessToken();
    if (!token) {
      setLoading(false);
      setRetrying(false);
      setError('Inicia sesión para consultar tu Perfil Maestro.');
      return;
    }
    const isRetry = attemptedLoadRef.current;
    attemptedLoadRef.current = true;
    setLoading(true);
    setRetrying(isRetry);
    fetchMemberIntelligence(token)
      .then((view) => {
        setData(view);
        setError(null);
      })
      .catch((err) => {
        setError(intelligenceLoadError(err));
      })
      .finally(() => {
        setLoading(false);
        setRetrying(false);
      });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveCut = async () => {
    const token = getAccessToken();
    if (!token || savingCut) return;
    setSavingCut(true);
    setCutError(null);
    setCutMessage(null);
    try {
      const commandKey = `reeval-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await recordReevaluationSnapshot(token, { commandKey, territory: 'ALL' });
      setCutMessage(
        res.repeated
          ? 'Esta lectura ya estaba guardada.'
          : 'Lectura guardada. Tu exploración anterior se conserva intacta.',
      );
      load();
    } catch (err) {
      setCutError(err instanceof Error ? err.message : 'No pudimos guardar la lectura.');
    } finally {
      setSavingCut(false);
    }
  };

  if (error && !data) {
    return <MemberError title="Perfil Maestro" message={error} onRetry={load} retrying={retrying} />;
  }
  if (loading && !data) return <MemberLoading label="Cargando tu Perfil Maestro…" lines={3} />;
  if (!data) return <MemberLoading label="Cargando tu Perfil Maestro…" lines={3} />;

  const composed = composeMasterProfile(data);
  const recent = data.profile?.state === 'RECENT_CHANGE' ? recentChangeCopy(data) : null;
  const notableRecent = recent?.changed ? recent : null;

  const headline = notableRecent?.body ?? composed.headline;
  const headlineVariant = notableRecent ? 'personal' : composed.headlineVariant;
  const support = notableRecent ? 'La lectura anterior sigue guardada en Memoria.' : composed.support;
  const primary: ComposedAction = notableRecent
    ? { label: notableRecent.label, href: notableRecent.href, kind: 'navigate' }
    : composed.primary;
  const secondary = notableRecent ? null : composed.secondary;
  const primaryInWidget = !notableRecent && composed.primaryInExplorationWidget;

  const canWrite = data.access?.canWritePlansAndRecords !== false;
  const totals = data.territories.reduce(
    (sum, t) => ({
      settled: sum.settled + t.coverage.settled,
      required: sum.required + t.coverage.required,
      exceptions: sum.exceptions + t.coverage.exceptions,
    }),
    { settled: 0, required: 0, exceptions: 0 },
  );

  const showEvolutionSection = composed.showEvolution || composed.showKnowing;
  const exploredMandala: Partial<Record<TerritoryCode, boolean>> = {
    MENTALIDAD: (data.territories.find((t) => t.territory.toUpperCase() === 'MENTALIDAD')?.coverage.settled ?? 0) > 0,
    RELACIONES: (data.territories.find((t) => t.territory.toUpperCase() === 'RELACIONES')?.coverage.settled ?? 0) > 0,
    FINANZAS: (data.territories.find((t) => t.territory.toUpperCase() === 'FINANZAS')?.coverage.settled ?? 0) > 0,
    SALUD_FISICA: (data.territories.find((t) => t.territory.toUpperCase() === 'SALUD_FISICA')?.coverage.settled ?? 0) > 0,
  };

  return (
    <MkMotionProvider>
      <MemberPage
        eyebrow="AUTOCONOCIMIENTO"
        title="Tu Perfil Maestro."
        intro="Una representación que evoluciona a medida que te conoces mejor."
        className={styles.widePage}
      >
        <div className={styles.layout}>
          <div className={styles.mainCol}>
            <RevealBlock delay={0} className={styles.mandalaHeroCard}>
              <div className={styles.mandalaHeroHead}>
                <span className={styles.mandalaBadge} aria-hidden="true">
                  <Eye size={18} />
                </span>
                <div>
                  <h2 className={styles.mandalaHeroTitle}>Tu realidad, en construcción.</h2>
                  <p className={styles.mandalaHeroSub}>
                    Tus respuestas reales, lecturas y reflexiones organizadas en un solo lugar.
                  </p>
                </div>
              </div>
              <LifeMandala explored={exploredMandala} compact />
            </RevealBlock>

            <RevealBlock delay={0.05}>
              <ProfileHero
                headline={headline}
                headlineVariant={headlineVariant}
                support={support}
                readOnlyNote={composed.readOnlyNote}
                primary={primary}
                secondary={secondary}
                hidePrimaryAction={primaryInWidget}
                savingCut={savingCut}
                onSaveCut={() => void handleSaveCut()}
                cutMessage={cutMessage}
                cutError={cutError}
              />
            </RevealBlock>

            {composed.showExplorationWidget ? (
              <RevealBlock delay={0.09}>
                <ExplorationWidget
                  settled={totals.settled}
                  required={totals.required}
                  exceptions={totals.exceptions}
                  ctaLabel={primaryInWidget ? primary.label : undefined}
                  ctaHref={primaryInWidget ? primary.href : undefined}
                  ctaVariant="primary"
                />
              </RevealBlock>
            ) : null}

            {composed.showKnowing ? (
              <RevealBlock delay={0.12}>
                <PillarsOverview pillars={data.pillars} alignment={data.alignment} />
              </RevealBlock>
            ) : null}

            <RevealBlock delay={0.15}>
              <TerritoryOverview territories={data.territories} />
            </RevealBlock>

            {composed.showMatrix && data.matrix && data.matrix.length > 0 ? (
              <RevealBlock delay={0.18}>
                <PillarTerritoryMatrix matrix={data.matrix} />
              </RevealBlock>
            ) : null}
          </div>

          <aside className={styles.sideCol} aria-label="Dirección, actividad y recorrido">
            <ActiveChangesSummary life={data.life} />

            <DirectionSummary
              direction={data.life?.direction ?? null}
            purposeSheet={data.purposeSheet}
            depth={data.depth}
          />

          {showEvolutionSection ? (
            <ProfileEvolution
              intelligence={data}
              canWrite={canWrite}
              hideSaveButton={primary.kind === 'save-cut'}
              savingCut={savingCut}
              onSaveCut={() => void handleSaveCut()}
            />
          ) : null}

          <ProfileMethodology alignment={data.alignment} depth={data.depth} />
        </aside>
      </div>
    </MemberPage>
    </MkMotionProvider>
  );
}
