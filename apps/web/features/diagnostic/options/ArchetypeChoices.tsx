'use client';

import type { AnswerOptionDto } from '@/lib/api';
import { ArchetypePortrait } from '@/components/archetype/ArchetypePortrait';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { ARCHETYPE_SLUGS, ARCHETYPES, type ArchetypeMeta } from '@/lib/archetypes';
import styles from './archetype.module.css';

const BY_LABEL = new Map<string, ArchetypeMeta>(
  ARCHETYPE_SLUGS.map((slug) => [ARCHETYPES[slug].label, ARCHETYPES[slug]]),
);

export function isArchetypeChoice(options: AnswerOptionDto[]): boolean {
  return options.length > 0 && options.every((option) => BY_LABEL.has(option.textEs));
}

export function ArchetypeChoices({
  options,
  selected,
  onSelect,
}: {
  options: AnswerOptionDto[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <ChoiceGroup value={selected} onValueChange={onSelect} aria-label="Arquetipos">
      {options.map((option) => {
        const meta = BY_LABEL.get(option.textEs);
        if (!meta) return null;
        return (
          <ChoiceOption
            key={option.id}
            value={option.id}
            className="dk-choice-option dk-archetype-card"
            title={meta.label}
            description={meta.tagline}
            icon={(
              <span className={styles.portrait}>
                <ArchetypePortrait slug={meta.slug} size="sm" />
              </span>
            )}
          >
            <span className={styles.extra}>{meta.balanced}</span>
            <span className={styles.extra}>
              Sombra: {meta.shadowPoles[0].label}, {meta.shadowPoles[1].label}. {meta.shadow.description}
            </span>
          </ChoiceOption>
        );
      })}
    </ChoiceGroup>
  );
}
