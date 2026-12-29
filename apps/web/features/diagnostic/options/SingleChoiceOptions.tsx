'use client';

import { motion, useReducedMotion } from 'motion/react';
import { Mars, Venus } from 'lucide-react';
import type { AnswerOptionDto } from '@/lib/api';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { optionListContainer, optionListItem } from '../diagnostic-motion';

type Props = {
  options: AnswerOptionDto[];
  selected: string | null;
  onSelect: (id: string) => void;
  figures?: boolean;
};

function sexFigure(text: string) {
  if (text === 'Hombre') return <Mars size={20} aria-hidden="true" />;
  if (text === 'Mujer') return <Venus size={20} aria-hidden="true" />;
  return undefined;
}

export function SingleChoiceOptions({ options, selected, onSelect, figures = false }: Props) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      variants={reduced ? undefined : optionListContainer}
      initial={reduced ? false : 'hidden'}
      animate={reduced ? undefined : 'show'}
    >
      <ChoiceGroup value={selected} onValueChange={onSelect} aria-label="Opciones de respuesta">
        {options.map((opt) => (
          <motion.div key={opt.id} variants={reduced ? undefined : optionListItem}>
            <ChoiceOption
              value={opt.id}
              title={opt.textEs}
              className="dk-choice-option"
              icon={figures ? sexFigure(opt.textEs) : undefined}
            />
          </motion.div>
        ))}
      </ChoiceGroup>
    </motion.div>
  );
}
