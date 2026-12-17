'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { fetchMemberIntelligence, type MemberIntelligenceView } from '@/lib/journey-api';
import { fetchDailyReflections, type DailyReflectionDto } from '@/lib/life/life-records-api';
import { ikigaiApi } from '@/lib/ikigai-api';
import { savedDateLabel } from '@/lib/direction-ui';
import styles from './DirectionSynthesisContext.module.css';

type PurposePiece = {
  component: string;
  label: string;
  meaning: string;
};

type IkigaiSynthesisSummary = {
  sessionId: string;
  statement: string | null;
  ideas: string[];
};

export function DirectionSynthesisContext({
  onInsertReference,
}: {
  onInsertReference: (text: string) => void;
}) {
  const [purposePieces, setPurposePieces] = useState<PurposePiece[]>([]);
  const [reflections, setReflections] = useState<DailyReflectionDto[]>([]);
  const [ikigai, setIkigai] = useState<IkigaiSynthesisSummary | null>(null);
  const [appliedKeys, setAppliedKeys] = useState<Record<string, boolean>>({});
  const [loaded, setLoaded] = useState(false);
  const [expanded, setExpanded] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : false,
  );

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    let cancelled = false;

    Promise.all([
      fetchMemberIntelligence(token).catch(() => null as MemberIntelligenceView | null),
      fetchDailyReflections(token).catch(() => [] as DailyReflectionDto[]),
      ikigaiApi.listMine(5).catch(() => null),
    ]).then(async ([intel, refs, mineRes]) => {
      if (cancelled) return;
      const worked = (intel?.purposeSheet ?? [])
        .filter((row) => Boolean(row.meaning?.trim()))
        .slice(0, 3)
        .map((row) => ({
          component: row.component,
          label: row.label,
          meaning: row.meaning.trim(),
        }));
      setPurposePieces(worked);

      const recentRefs = refs
        .filter((r) => Boolean(r.note?.trim()))
        .sort((a, b) => b.day.localeCompare(a.day))
        .slice(0, 2);
      setReflections(recentRefs);

      const chosen =
        mineRes?.sessions.find((s) => s.status === 'COMPLETED' || s.status === 'FOLLOW_UP') ??
        mineRes?.sessions[0] ??
        null;
      if (chosen) {
        const sessionRes = await ikigaiApi.getSession(chosen.id, null).catch(() => null);
        if (!cancelled) {
          const allIdeas = Object.values(sessionRes?.draft?.items ?? {})
            .flat()
            .map((item) => item.text?.trim())
            .filter((t): t is string => Boolean(t && t.length >= 2))
            .slice(0, 6);
          if (chosen.synthesisText || allIdeas.length > 0) {
            setIkigai({
              sessionId: chosen.id,
              statement: chosen.synthesisText ?? null,
              ideas: allIdeas,
            });
          }
        }
      }
      if (!cancelled) setLoaded(true);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  if (!loaded) return null;
  if (purposePieces.length === 0 && reflections.length === 0 && !ikigai) return null;

  function applyText(key: string, text: string) {
    onInsertReference(text);
    setAppliedKeys((prev) => ({ ...prev, [key]: true }));
  }

  return (
    <aside className={styles.wrap} aria-label="Contexto personal para construir tu dirección">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <p className={styles.eyebrow} style={{ margin: 0 }}>Lo que ya has expresado</p>
        <button
          type="button"
          className={styles.useBtn}
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? 'Ocultar' : 'Consultar lo que ya has expresado'}
        </button>
      </div>
      {expanded ? (
        <>
          <p className={styles.lead}>
            Vuelve a lo que ya has expresado para escribir con tus propias palabras. Usar una referencia es opcional y no sobrescribe tu borrador.
          </p>

          <ul className={styles.list}>
        {purposePieces.map((piece) => {
          const key = `purpose-${piece.component}`;
          const used = Boolean(appliedKeys[key]);
          return (
            <li key={key} className={`${styles.card} ${used ? styles.cardActive : ''}`}>
              <p className={styles.sourceTag}>Desde mi hoja de propósito</p>
              <p className={styles.quote}>«{piece.meaning}»</p>
              <div className={styles.foot}>
                <span className={styles.origin}>
                  {piece.label} ·{' '}
                  <Link href="/proposito/hoja" className={styles.originLink}>
                    Consultar
                  </Link>
                </span>
                <button
                  type="button"
                  className={styles.useBtn}
                  onClick={() => applyText(key, piece.meaning)}
                >
                  {used ? 'Añadida al borrador' : 'Usar como apoyo'}
                </button>
              </div>
            </li>
          );
        })}

        {reflections.map((ref) => {
          const key = `ref-${ref.id}`;
          const used = Boolean(appliedKeys[key]);
          return (
            <li key={key} className={`${styles.card} ${used ? styles.cardActive : ''}`}>
              <p className={styles.sourceTag}>Desde mis reflexiones</p>
              <p className={styles.quote}>«{ref.note}»</p>
              <div className={styles.foot}>
                <span className={styles.origin}>
                  Escrito por ti, {savedDateLabel(ref.day)}
                </span>
                <button
                  type="button"
                  className={styles.useBtn}
                  onClick={() => applyText(key, ref.note ?? '')}
                >
                  {used ? 'Añadida al borrador' : 'Usar como apoyo'}
                </button>
              </div>
            </li>
          );
        })}

        {ikigai ? (
          <li className={`${styles.card} ${appliedKeys['ikigai'] ? styles.cardActive : ''}`}>
            <p className={styles.sourceTag}>Desde mi IKIGAI</p>
            {ikigai.statement ? (
              <p className={styles.quote}>«{ikigai.statement}»</p>
            ) : null}
            {ikigai.ideas.length > 0 ? (
              <div className={styles.chips}>
                {ikigai.ideas.map((idea) => (
                  <span key={idea} className={styles.chip}>
                    {idea}
                  </span>
                ))}
              </div>
            ) : null}
            <div className={styles.foot}>
              <span className={styles.origin}>
                <Link
                  href={ikigai.statement ? `/ikigai/s/${ikigai.sessionId}/resultado` : `/ikigai/s/${ikigai.sessionId}`}
                  className={styles.originLink}
                >
                  Ver en IKIGAI
                </Link>
              </span>
              {ikigai.statement ? (
                <button
                  type="button"
                  className={styles.useBtn}
                  onClick={() => applyText('ikigai', ikigai.statement!)}
                >
                  {appliedKeys['ikigai'] ? 'Añadida al borrador' : 'Usar como apoyo'}
                </button>
              ) : null}
            </div>
          </li>
        ) : null}
      </ul>
        </>
      ) : null}
    </aside>
  );
}
