'use client';

import type { CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { MkIcon, territoryIdentity } from '@/components/ui/MkIcon';
import type { TerritoryCode } from '@/components/member/visuals/MasteryArt';
import type { ExploreTerritory } from './explore-state';
import styles from './ExploreAtlas.module.css';

const COPY: Record<TerritoryCode, string> = {
  MENTALIDAD: 'Cómo piensas, sientes y decides.',
  RELACIONES: 'Los vínculos que construyes y cuidas.',
  FINANZAS: 'Tu relación con el dinero y tus recursos.',
  SALUD_FISICA: 'Tu cuerpo, descanso y bienestar.',
};

function TerritoryMotif({ code }: { code: TerritoryCode }) {
  if (code === 'MENTALIDAD') {
    return (
      <svg className={styles.motif} viewBox="0 0 160 160" aria-hidden="true">
        <circle cx="128" cy="28" r="46" fill="none" stroke="currentColor" strokeWidth="1" />
        <circle cx="128" cy="28" r="30" fill="none" stroke="currentColor" strokeWidth="1" />
        <circle cx="128" cy="28" r="14" fill="none" stroke="currentColor" strokeWidth="1" />
      </svg>
    );
  }
  if (code === 'RELACIONES') {
    return (
      <svg className={styles.motif} viewBox="0 0 160 160" aria-hidden="true">
        <circle cx="118" cy="34" r="34" fill="none" stroke="currentColor" strokeWidth="1" />
        <circle cx="142" cy="52" r="34" fill="none" stroke="currentColor" strokeWidth="1" />
      </svg>
    );
  }
  if (code === 'FINANZAS') {
    return (
      <svg className={styles.motif} viewBox="0 0 160 160" aria-hidden="true">
        <path d="M86 18h52v52" fill="none" stroke="currentColor" strokeWidth="1" />
        <path d="M98 30h40v40" fill="none" stroke="currentColor" strokeWidth="1" />
        <path d="M110 42h28v28" fill="none" stroke="currentColor" strokeWidth="1" />
      </svg>
    );
  }
  return (
    <svg className={styles.motif} viewBox="0 0 160 160" aria-hidden="true">
      <circle cx="132" cy="30" r="42" fill="none" stroke="currentColor" strokeWidth="1" />
      <circle cx="132" cy="30" r="26" fill="none" stroke="currentColor" strokeWidth="1" />
      <path d="M104 30h56" fill="none" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}

export function ExploreAtlas({ territories }: { territories: ExploreTerritory[] }) {
  const byCode = new Map(territories.map((row) => [row.code, row]));

  return (
    <section className={styles.atlas} aria-labelledby="mk-explore-prompt">
      <header className={styles.intro}>
        <h2 id="mk-explore-prompt" className={styles.prompt}>
          ¿Qué quieres comprender?
        </h2>
        <p className={styles.lead}>Elige un ámbito para profundizar en ti.</p>
      </header>
      <div className={styles.grid}>
        {(['MENTALIDAD', 'RELACIONES', 'FINANZAS', 'SALUD_FISICA'] as TerritoryCode[]).map((code) => {
          const row = byCode.get(code);
          const identity = territoryIdentity(code);
          if (!row) return null;
          const complete = row.kind === 'ready';
          return (
            <Link
              key={code}
              href={row.href}
              className={styles.card}
              data-kind={row.kind}
              data-territory={code}
              aria-label={`${identity.label}. ${COPY[code]}${row.kind === 'progress' ? `. Continuar. ${row.status}` : complete ? '. Exploración completada' : ''}`}
              style={
                {
                  '--accent': identity.color,
                  '--accent-soft': identity.bg,
                } as CSSProperties
              }
            >
              <TerritoryMotif code={code} />
              <span className={styles.top}>
                <span className={styles.icon} aria-hidden="true">
                  <MkIcon concept={identity.concept} size={30} />
                </span>
                {complete ? (
                  <span className={styles.completeMark} aria-hidden="true">
                    <Check size={18} strokeWidth={2.5} />
                  </span>
                ) : (
                  <ArrowRight className={styles.arrow} size={16} aria-hidden="true" />
                )}
              </span>
              <span className={styles.copy}>
                <span className={styles.name}>{identity.label}</span>
                <span className={styles.description}>{COPY[code]}</span>
                {row.kind === 'progress' ? <span className={styles.status}>Continuar</span> : null}
                {complete ? (
                  <span className={styles.statusComplete}>
                    <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                    {row.status}
                  </span>
                ) : null}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
