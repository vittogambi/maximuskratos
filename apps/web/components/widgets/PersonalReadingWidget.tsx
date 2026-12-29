'use client';

import { BookOpen, ChevronDown } from 'lucide-react';
import { StatusDot } from '@/components/ui/StatusDot';
import styles from './PersonalReadingWidget.module.css';

export interface DeclaredEvidenceItem {
  raw: string;
  question: string | null;
  answer: string;
}

export interface PersonalReadingWidgetProps {
  /** Real interpretation sentence returned by the domain reading engine. */
  interpretation: string;
  /** Declared answer evidence supporting this possible reading. */
  evidence: DeclaredEvidenceItem[];
  /** Optional recognition statement chosen by the user during plan design. */
  recognition?: string | null;
  /** Whether the supporting evidence disclosure starts expanded (default: true). */
  defaultOpen?: boolean;
}

function parseScaleValue(answer: string): number | null {
  const marked = answer.match(/^Marcaste (\d) de 5\.?/i);
  const compact = answer.match(/^(\d) de 5\b/);
  const match = marked ?? compact;
  if (!match) return null;
  const val = Number(match[1]);
  return val >= 1 && val <= 5 ? val : null;
}

/**
 * PersonalReadingWidget — Progressive-disclosure editorial reading card.
 *
 * Level 1: System-derived possible interpretation in Noto Serif (no repetitive badge clutter).
 * Level 2: User recognition badge when already confirmed/partial.
 * Level 3: Expandable declared-evidence disclosure preserving exact original questions,
 *          declared answers, and an honest 5-segment position bar when backed by a 1–5 scale answer.
 */
export function PersonalReadingWidget({
  interpretation,
  evidence,
  recognition,
  defaultOpen = true,
}: PersonalReadingWidgetProps) {
  return (
    <article className={styles.item}>
      {recognition ? (
        <div className={styles.top}>
          <span className={styles.recognition}>
            <StatusDot tone="success" />
            {recognition}
          </span>
        </div>
      ) : (
        <p className={styles.eyebrow}>Una posible lectura</p>
      )}

      <p className={styles.interpretation}>{interpretation}</p>

      {evidence.length > 0 ? (
        <details className={styles.evidenceDetails} open={defaultOpen}>
          <summary className={styles.evidenceSummary}>
            <span className={styles.evidenceSummaryLead}>
              <BookOpen size={14} aria-hidden="true" />
              <span>Ver en qué respuesta se basa</span>
            </span>
            <ChevronDown size={15} className={styles.chevron} aria-hidden="true" />
          </summary>

          <div className={styles.evidenceList} aria-label="Respuestas declaradas que respaldan esta lectura">
            {evidence.map((item) => {
              const scaleVal = parseScaleValue(item.answer);
              return (
                <div key={item.raw} className={styles.evidenceItem}>
                  {item.question ? <p className={styles.question}>{item.question}</p> : null}
                  {scaleVal != null ? (
                    <>
                      <div className={styles.factRow}>
                        <span className={styles.factLabel}>Tu respuesta en la escala</span>
                        <span className={styles.factValue}>{item.answer}</span>
                      </div>
                      <div className={styles.scaleTrack} aria-hidden="true">
                        {[1, 2, 3, 4, 5].map((point) => (
                          <span
                            key={point}
                            className={`${styles.scaleSegment} ${point === scaleVal ? styles.scaleSegmentActive : ''}`}
                          />
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className={styles.factValue}>{item.answer}</p>
                  )}
                </div>
              );
            })}
          </div>
        </details>
      ) : null}
    </article>
  );
}
