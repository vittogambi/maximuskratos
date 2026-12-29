import type { MkIconConcept } from '@/components/ui/MkIcon';
import type { ModuleProgressDto } from '@/lib/api';

export type PersonalExploreTopic = {
  id: string;
  label: string;
  hint: string;
  icon: MkIconConcept;
  modules: readonly string[];
};

export const PERSONAL_EXPLORE_TOPICS: readonly PersonalExploreTopic[] = [
  {
    id: 'origin',
    label: 'Origen e historia personal',
    hint: 'Linaje, herencia y lo que transformas.',
    icon: 'purpose.heritage',
    modules: ['e-per-origen'],
  },
  {
    id: 'identity',
    label: 'Identidad y valores',
    hint: 'Valores, estándares y el carácter que cultivas.',
    icon: 'purpose.identity',
    modules: ['e-per-valores', 'e-per-estandares', 'e-per-identidad'],
  },
  {
    id: 'vision',
    label: 'Visión y sentido',
    hint: 'Horizonte, sentido y dirección interior.',
    icon: 'purpose.vision',
    modules: ['e-per-vision'],
  },
];

/** Partes del cuestionario que se listan en pantalla solo como referencia, sin entrada directa. */
export type PersonalExploreDescriptiveItem = {
  slug: string;
  label: string;
  hint: string;
  icon: MkIconConcept;
};

export const PERSONAL_EXPLORE_DESCRIPTIVE: readonly PersonalExploreDescriptiveItem[] = [
  {
    slug: 'e-per-dificultades',
    label: 'Dificultades',
    hint: 'Patrones que evitas reconocer y cómo te frenan.',
    icon: 'purpose.difficulties',
  },
  {
    slug: 'e-per-personalidad',
    label: 'Factores de la personalidad',
    hint: 'Tendencias naturales y fortalezas con el modelo Big Five.',
    icon: 'purpose.personality',
  },
  {
    slug: 'e-per-ikigai',
    label: 'Ikigai',
    hint: 'Cruce entre deseo, capacidad, contribución y sustento.',
    icon: 'purpose.ikigai',
  },
  {
    slug: 'e-per-huella',
    label: 'Huella personal',
    hint: 'El sello que dejas y cómo quieres encarnar tu legado.',
    icon: 'purpose.footprint',
  },
];

export type TopicProgressKind = 'idle' | 'progress' | 'complete' | 'locked';

export type TopicProgress = {
  kind: TopicProgressKind;
  answered: number;
  total: number;
  statusLabel: string;
  entryModule: string | null;
};

export function topicProgressFor(
  topic: PersonalExploreTopic,
  modules: ModuleProgressDto[] | null | undefined,
): TopicProgress {
  const bySlug = new Map((modules ?? []).map((row) => [row.slug, row]));
  const rows = topic.modules.map((slug) => bySlug.get(slug)).filter((row): row is ModuleProgressDto => Boolean(row));
  const answered = rows.reduce((sum, row) => sum + row.answeredQuestions, 0);
  const total = rows.reduce((sum, row) => sum + row.totalQuestions, 0);
  const allLocked = rows.length > 0 && rows.every((row) => row.status === 'LOCKED');
  const complete = total > 0 && answered >= total && rows.every((row) => row.status === 'COMPLETE' || row.answeredQuestions >= row.totalQuestions);

  let kind: TopicProgressKind = 'idle';
  if (allLocked && answered === 0) kind = 'locked';
  else if (complete) kind = 'complete';
  else if (answered > 0) kind = 'progress';

  const statusLabel =
    kind === 'complete'
      ? 'Exploración completada'
      : kind === 'progress'
        ? total > 0
          ? `${answered} de ${total} preguntas respondidas`
          : 'En elaboración'
        : kind === 'locked'
          ? 'Disponible al avanzar en el cuestionario'
          : 'Por explorar';

  const entryModule =
    rows.find((row) => row.status !== 'LOCKED' && row.answeredQuestions < row.totalQuestions)?.slug
    ?? rows.find((row) => row.status !== 'LOCKED')?.slug
    ?? topic.modules[0]
    ?? null;

  return { kind, answered, total, statusLabel, entryModule };
}

export function personalModuleSlugs(): string[] {
  return [
    ...PERSONAL_EXPLORE_TOPICS.flatMap((topic) => [...topic.modules]),
    ...PERSONAL_EXPLORE_DESCRIPTIVE.map((item) => item.slug),
  ];
}