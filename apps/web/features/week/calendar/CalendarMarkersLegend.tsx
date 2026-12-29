'use client';

import { useEffect, useId, useState } from 'react';
import { ChevronDown, ChevronUp, CircleHelp } from 'lucide-react';
import { STATUS_COLOR } from '@/components/time/calendar-colors';
import styles from './CalendarMarkersLegend.module.css';

export type CalendarLegendTypeItem = {
  id: string;
  label: string;
  color: string;
};

const STATUS_MARKERS = [
  { id: 'planned', glyph: '●', label: 'Programada', color: STATUS_COLOR.planned },
  { id: 'done', glyph: '✓', label: 'Realizada', color: STATUS_COLOR.done },
  { id: 'partial', glyph: '◐', label: 'Parcial', color: STATUS_COLOR.partial },
  { id: 'unrecorded', glyph: '◌', label: 'Sin registro', color: STATUS_COLOR.unrecorded },
  { id: 'skipped', glyph: '−', label: 'No realizada', color: STATUS_COLOR.skipped },
  { id: 'na', glyph: '⊘', label: 'No correspondía', color: STATUS_COLOR.na },
  { id: 'reflect', glyph: '✦', label: 'Reflexión', color: STATUS_COLOR.reflect },
] as const;

type Props = {
  typeItems?: CalendarLegendTypeItem[];
  /** Muestra el bloque de tipos de actividad de la semana visible. */
  showTypes?: boolean;
  /** En pantallas estrechas la leyenda empieza plegada. */
  collapseOnMobile?: boolean;
};

export function CalendarMarkersLegend({ typeItems = [], showTypes = true, collapseOnMobile = true }: Props) {
  const panelId = useId();
  const [mobile, setMobile] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)');
    const sync = () => {
      setMobile(media.matches);
      if (!media.matches) setExpanded(true);
    };
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  const types = showTypes ? typeItems : [];
  const collapsed = collapseOnMobile && mobile && !expanded;

  if (collapsed) {
    return (
      <div className={styles.wrap}>
        <button
          type="button"
          className={styles.disclosure}
          aria-expanded={false}
          aria-controls={panelId}
          onClick={() => setExpanded(true)}
        >
          <CircleHelp size={18} aria-hidden="true" />
          <span className={styles.disclosureText}>Qué significan los signos del calendario</span>
          <ChevronDown size={18} aria-hidden="true" className={styles.disclosureChevron} />
        </button>
      </div>
    );
  }

  return (
    <div className={styles.wrap}>
      {collapseOnMobile && mobile ? (
        <button
          type="button"
          className={styles.collapseBtn}
          aria-expanded
          aria-controls={panelId}
          onClick={() => setExpanded(false)}
        >
          <span>Ocultar leyenda</span>
          <ChevronUp size={16} aria-hidden="true" />
        </button>
      ) : null}
      <div id={panelId} className={styles.panel}>
        <section className={styles.section} aria-labelledby={`${panelId}-estado`}>
          <h3 id={`${panelId}-estado`} className={styles.sectionTitle}>
            Estado
          </h3>
          <ul className={styles.itemGrid}>
            {STATUS_MARKERS.map((row) => (
              <li key={row.id} className={styles.item}>
                <b className={styles.glyph} style={{ color: row.color }} aria-hidden="true">
                  {row.glyph}
                </b>
                <span>{row.label}</span>
              </li>
            ))}
          </ul>
        </section>
        {types.length > 0 ? (
          <section className={styles.section} aria-labelledby={`${panelId}-tipo`}>
            <h3 id={`${panelId}-tipo`} className={styles.sectionTitle}>
              Tipo
            </h3>
            <ul className={styles.itemGrid}>
              {types.map((row) => (
                <li key={row.id} className={styles.item}>
                  <i className={styles.typeSwatch} style={{ background: row.color }} aria-hidden="true" />
                  <span>{row.label}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}