'use client';

import { ArchetypePortrait } from '@/components/archetype/ArchetypePortrait';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import styles from './archetype.module.css';
import {
  ARCHETYPES,
  ARCHETYPE_SLUGS,
  type ArchetypeSlug,
} from '@/lib/archetypes';

export function archetypeSlugFromStored(value: string): ArchetypeSlug | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (ARCHETYPE_SLUGS.includes(trimmed as ArchetypeSlug)) return trimmed as ArchetypeSlug;
  const byLabel = ARCHETYPE_SLUGS.find((slug) => ARCHETYPES[slug].label === trimmed);
  return byLabel ?? null;
}

export function ArchetypeOriginPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (slug: ArchetypeSlug) => void;
}) {
  const selected = archetypeSlugFromStored(value);
  const archetype = selected ? ARCHETYPES[selected] : null;

  return (
    <div className={styles.origin}>
      <p className={styles.originIntro}>
        Elige el arquetipo que mejor te describa. Puedes revisar equilibrio y sombra antes de continuar.
      </p>

      <ChoiceGroup
        value={selected}
        onValueChange={(slug) => onChange(slug as ArchetypeSlug)}
        aria-label="Arquetipos"
        className={styles.grid}
      >
        {ARCHETYPE_SLUGS.map((slug) => {
          const meta = ARCHETYPES[slug];
          return (
            <ChoiceOption
              key={slug}
              value={slug}
              variant="tile"
              title={meta.label}
              icon={(
                <span className={styles.portrait}>
                  <ArchetypePortrait slug={slug} size="md" decorative />
                </span>
              )}
            />
          );
        })}
      </ChoiceGroup>

      {archetype && selected ? (
        <section
          id="dk-archetype-origin-panel"
          className={styles.panel}
          aria-live="polite"
          aria-labelledby="dk-archetype-reading-name"
        >
          <h3 id="dk-archetype-reading-name" className={styles.srOnly}>{archetype.label}</h3>
          <p className={styles.function}>{archetype.tagline}</p>
          <p className={styles.desc}>{archetype.description}</p>
          <dl className={styles.reading}>
            <div className={styles.readingItem}>
              <dt className={styles.balance}>En equilibrio</dt>
              <dd>{archetype.balanced}</dd>
            </div>
            {archetype.shadowPoles.map((pole) => (
              <div key={pole.label} className={styles.readingItem}>
                <dt className={styles.shadow}>
                  <span className={styles.kind}>Sombra</span>
                  <span className={styles.pole}>{pole.label}</span>
                </dt>
                <dd>{pole.description}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : (
        <p className={styles.hint}>Toca un arquetipo para ver su lectura y confirmar tu elección.</p>
      )}
    </div>
  );
}
