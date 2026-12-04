'use client';

import { useEffect, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import type { MemberIntelligenceView } from '@/lib/journey-api';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ButtonLink } from '@/components/ui/Button';
import styles from './PillarTerritoryMatrix.module.css';

export type PillarTerritoryMatrixProps = {
  matrix: NonNullable<MemberIntelligenceView['matrix']>;
};

const PILLAR_ORDER = ['ESPIRITU', 'MENTE', 'CUERPO'] as const;
const PILLAR_SHORT: Record<string, string> = {
  ESPIRITU: 'Espíritu',
  MENTE: 'Mente',
  CUERPO: 'Cuerpo',
};

const TERRITORY_ORDER = ['MENTALIDAD', 'RELACIONES', 'FINANZAS', 'SALUD_FISICA'] as const;
const TERRITORY_SHORT: Record<string, string> = {
  MENTALIDAD: 'Mentalidad',
  RELACIONES: 'Relaciones',
  FINANZAS: 'Finanzas',
  SALUD_FISICA: 'Salud física',
};

type MatrixCell = NonNullable<MemberIntelligenceView['matrix']>[number];
type CellKind = 'unlinked' | 'unexplored' | 'partial' | 'evidence';

function cellKind(cell: MatrixCell): CellKind {
  if (cell.state === 'CON_INFORMACION') return 'evidence';
  if (cell.state === 'PARCIAL') return 'partial';
  if (cell.referenceCount === 0) return 'unlinked';
  return 'unexplored';
}

function cellAccessibleStatus(kind: CellKind): string {
  if (kind === 'unlinked') return 'Sin vínculo';
  if (kind === 'unexplored') return 'Por explorar';
  if (kind === 'partial') return 'Parcial';
  return 'Con evidencia';
}

function cellVisualLabel(kind: CellKind): string {
  if (kind === 'unlinked') return '—';
  if (kind === 'unexplored') return 'Por explorar';
  if (kind === 'partial') return 'Parcial';
  return 'Evidencia';
}

export function PillarTerritoryMatrix({ matrix }: PillarTerritoryMatrixProps) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const cellButtons = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!selectedKey || !isDesktop) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const key = selectedKey;
      setSelectedKey(null);
      cellButtons.current[key]?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedKey, isDesktop]);

  if (matrix.length === 0) return null;

  const cellMap = new Map(matrix.map((cell) => [`${cell.pillar}:${cell.territory}`, cell]));
  const selectedCell = selectedKey ? cellMap.get(selectedKey) ?? null : null;
  const selectedKind = selectedCell ? cellKind(selectedCell) : null;

  const closeInspector = () => {
    const key = selectedKey;
    setSelectedKey(null);
    if (key) {
      requestAnimationFrame(() => cellButtons.current[key]?.focus());
    }
  };

  const renderInspectorContent = (cell: MatrixCell, kind: CellKind) => {
    if (kind === 'unlinked') {
      return (
        <div className={styles.inspectorContent}>
          <p className={styles.inspectorBody}>
            Este cruce no tiene preguntas asignadas en el instrumento. No representa una carencia ni una tarea pendiente.
          </p>
        </div>
      );
    }

    return (
      <div className={styles.inspectorContent}>
        <p className={styles.inspectorLead}>{cell.explanation.represents}</p>
        <p className={styles.inspectorBody}>{cell.explanation.exists}</p>
        {cell.evidence.length > 0 ? (
          <ul className={styles.evidenceList}>
            {cell.evidence.map((item) => (
              <li key={item.sourceRef} className={styles.evidenceItem}>
                {item.note}
              </li>
            ))}
          </ul>
        ) : null}
        <div className={styles.inspectorActions}>
          <ButtonLink variant="secondary" href={`/ambito/${cell.territory}`}>
            Ver ámbito
          </ButtonLink>
          <ButtonLink
            variant="ghost"
            href={`/perfil/reevaluar?territorio=${encodeURIComponent(cell.territory)}`}
          >
            Actualizar ámbito
          </ButtonLink>
        </div>
      </div>
    );
  };

  return (
    <section className={styles.section} aria-labelledby="mk-matrix-heading">
      <div className={styles.header}>
        <h3 id="mk-matrix-heading" className={styles.heading}>
          Cómo se relacionan tus respuestas
        </h3>
        <button
          type="button"
          className={styles.infoBtn}
          aria-label="Cómo interpretar esta matriz"
          onClick={() => setInfoOpen(true)}
        >
          <Info size={18} aria-hidden="true" />
        </button>
      </div>

      <div className={styles.card}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <caption className="mk-mx-sr-only">Relación entre pilares y ámbitos</caption>
            <thead>
              <tr>
                <th scope="col" className={styles.cornerHead}>
                  <span className="mk-mx-sr-only">Ámbito</span>
                </th>
                {PILLAR_ORDER.map((pillar) => (
                  <th key={pillar} scope="col" className={styles.colHead}>
                    {PILLAR_SHORT[pillar]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TERRITORY_ORDER.map((territory, rowIndex) => (
                <tr key={territory}>
                  <th scope="row" className={styles.rowHead}>
                    {TERRITORY_SHORT[territory]}
                  </th>
                  {PILLAR_ORDER.map((pillar, colIndex) => {
                    const key = `${pillar}:${territory}`;
                    const cell = cellMap.get(key);
                    if (!cell) {
                      return (
                        <td key={key} className={styles.td}>
                          <span className={styles.dash} aria-hidden="true">
                            —
                          </span>
                        </td>
                      );
                    }
                    const kind = cellKind(cell);
                    const isSelected = selectedKey === key;
                    const toneClass =
                      kind === 'evidence'
                        ? styles.cellEvidence
                        : kind === 'partial'
                          ? styles.cellPartial
                          : kind === 'unlinked'
                            ? styles.cellUnlinked
                            : styles.cellUnexplored;

                    return (
                      <td key={key} className={styles.td}>
                        <button
                          type="button"
                          ref={(node) => {
                            cellButtons.current[key] = node;
                          }}
                          className={`${styles.cellBtn} ${toneClass} ${isSelected ? styles.cellSelected : ''}`}
                          aria-expanded={isSelected}
                          aria-label={`${cell.label}, ${cellAccessibleStatus(kind)}`}
                          onClick={() => setSelectedKey(isSelected ? null : key)}
                          onKeyDown={(event) => {
                            const delta =
                              event.key === 'ArrowRight'
                                ? [1, 0]
                                : event.key === 'ArrowLeft'
                                  ? [-1, 0]
                                  : event.key === 'ArrowDown'
                                    ? [0, 1]
                                    : event.key === 'ArrowUp'
                                      ? [0, -1]
                                      : null;
                            if (!delta) return;
                            const nextCol = colIndex + delta[0];
                            const nextRow = rowIndex + delta[1];
                            if (
                              nextCol < 0 ||
                              nextRow < 0 ||
                              nextCol >= PILLAR_ORDER.length ||
                              nextRow >= TERRITORY_ORDER.length
                            ) {
                              return;
                            }
                            event.preventDefault();
                            cellButtons.current[
                              `${PILLAR_ORDER[nextCol]}:${TERRITORY_ORDER[nextRow]}`
                            ]?.focus();
                          }}
                        >
                          {kind === 'partial' || kind === 'evidence' ? (
                            <span className={styles.dot} aria-hidden="true" />
                          ) : null}
                          <span className={styles.cellLabel}>{cellVisualLabel(kind)}</span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className={styles.hint}>
          Selecciona una relación para conocer las respuestas que la respaldan.
        </p>

        {isDesktop && selectedCell && selectedKind ? (
          <div
            className={styles.desktopInspector}
            role="region"
            aria-label={`Detalle de ${selectedCell.label}`}
          >
            <div className={styles.inspectorHeader}>
              <h4 className={styles.inspectorTitle}>{selectedCell.label}</h4>
              <button type="button" className={styles.closeBtn} onClick={closeInspector}>
                Cerrar
              </button>
            </div>
            {renderInspectorContent(selectedCell, selectedKind)}
          </div>
        ) : null}
      </div>

      {!isDesktop ? (
        <BottomSheet
          open={Boolean(selectedCell && selectedKind)}
          onOpenChange={(open) => {
            if (!open) closeInspector();
          }}
          title={selectedCell?.label ?? ''}
        >
          {selectedCell && selectedKind ? renderInspectorContent(selectedCell, selectedKind) : null}
        </BottomSheet>
      ) : null}

      <BottomSheet
        open={infoOpen}
        onOpenChange={setInfoOpen}
        title="Cómo interpretar esta matriz"
      >
        <div className={styles.inspectorContent}>
          <p className={styles.inspectorBody}>
            Solo se muestran relaciones contempladas por la metodología de MK. Un guion indica que ese cruce no tiene preguntas asignadas, no una carencia personal.
          </p>
          <ul className={styles.legendList}>
            <li>
              <strong>—</strong> Sin vínculo en el instrumento
            </li>
            <li>
              <strong>Por explorar</strong> Tiene preguntas asignadas, aún sin respuestas
            </li>
            <li>
              <strong>Parcial</strong> Cuenta con algunas respuestas registradas
            </li>
            <li>
              <strong>Evidencia</strong> Cuenta con respuestas suficientes en ese cruce
            </li>
          </ul>
        </div>
      </BottomSheet>
    </section>
  );
}
