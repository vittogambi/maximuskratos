'use client';

import type { IkigaiDefinition, IkigaiDraft } from '@/lib/ikigai-api';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { CONTRAST_SUBJECT } from '@/lib/ikigai-ui/copy';
import { contrastScreens, speakOfDirection } from '@/lib/ikigai-ui/format';

export function IkigaiContrastStep({
  definition,
  draft,
  index,
  onChange,
}: {
  definition: IkigaiDefinition;
  draft: IkigaiDraft;
  index: number;
  onChange: (draft: IkigaiDraft) => void;
}) {
  const screens = contrastScreens(draft);
  const screen = screens[index];
  if (!screen) return null;
  const criterion = definition.criteria.find((c) => c.key === screen.criterionKey);
  const hyp = draft.hypotheses.find((h) => h.id === screen.hypId);
  if (!criterion || !hyp) return null;
  const answered = Object.prototype.hasOwnProperty.call(hyp.criteria, screen.criterionKey);
  const value = hyp.criteria[screen.criterionKey];
  const prompt = speakOfDirection(criterion.text);

  function setValue(next: 1 | 2 | 3 | 4 | 5 | null) {
    onChange({
      ...draft,
      hypotheses: draft.hypotheses.map((h) =>
        h.id === screen.hypId
          ? { ...h, criteria: { ...h.criteria, [screen.criterionKey]: next } }
          : h,
      ),
    });
  }

  const skipped = answered && value == null;

  return (
    <div className="ik-contrast">
      <article className="ik-contrast__subject">
        <p className="ik-contrast__label">{CONTRAST_SUBJECT}</p>
        <p className="ik-contrast__phrase">{hyp.text}</p>
      </article>
      <p className="ik-contrast__kicker">{criterion.label}</p>
      <h1 className="ik-question font-body">{prompt}</h1>
      <ChoiceGroup
        value={answered && value != null ? String(value) : null}
        onValueChange={(next) => setValue(Number(next) as 1 | 2 | 3 | 4 | 5)}
        aria-label={prompt}
      >
        {definition.likertAnchors.map((anchor) => (
          <ChoiceOption key={anchor.value} value={String(anchor.value)} title={anchor.label} />
        ))}
      </ChoiceGroup>
      <Button variant="secondary" aria-pressed={skipped} onClick={() => setValue(null)}>
        {definition.skipCriterionLabel}
      </Button>
      {answered ? <span className="sr-only">Respondido</span> : null}
    </div>
  );
}
