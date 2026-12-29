
const NAME = [
  'formulario-v1:E-PER-000!R7',
  'formulario-v1:E-PER-000!R8',
  'formulario-v1:E-PER-000!R9',
  'formulario-v1:E-PER-000!R10',
];

const SURNAME = [
  'formulario-v1:E-PER-000!R12',
  'formulario-v1:E-PER-000!R13',
  'formulario-v1:E-PER-000!R14',
  'formulario-v1:E-PER-000!R15',
];

const LINE = [
  'formulario-v1:E-PER-000!R17',
  'formulario-v1:E-PER-000!R18',
  'formulario-v1:E-PER-000!R19',
  'formulario-v1:E-PER-000!R20',
  'formulario-v1:E-PER-000!R22',
  'formulario-v1:E-PER-000!R23',
];

const ORIGIN_HEADING = new Map<string, string>([
  ...NAME.map(
    (ref) => [ref, 'Mi nombre: el comienzo de mi historia'] as const,
  ),
  ...SURNAME.map(
    (ref) => [ref, 'Mi apellido: la historia que me precede'] as const,
  ),
  ...LINE.map(
    (ref) => [ref, 'Mis raíces y mi legado'] as const,
  ),
]);

export function moduleDisplayTitle(
  slug: string | null | undefined,
  title: string | null | undefined,
): string | null {
  if (slug === 'e-per-dificultades') return 'Dificultades';
  return title ?? null;
}

export function shadowHeading(
  heading: string | null | undefined,
): { family: string; ambit: string } | null {
  if (!heading) return null;

  const marker = '. Ámbito: ';
  const at = heading.indexOf(marker);

  if (at < 0) return null;

  return {
    family: heading.slice(0, at),
    ambit: heading.slice(at + marker.length),
  };
}

const MODULE_INTRO: Record<string, string[]> = {
  'e-aud-s1': [
    'Cómo te ves, qué piensas de ti y quién quieres llegar a ser.',
  ],

  'e-aud-s2': [
    'Cómo cuidas tu cuerpo, descansas y mantienes tus hábitos.',
  ],

  'e-aud-s3': [
    'Cómo organizas tu tiempo y con quién compartes tu día a día.',
  ],

  'e-aud-s4': [
    'Cómo gestionas tus ingresos, gastos, ahorros y compromisos financieros.',
  ],

  'e-aud-s5': [
    'Cómo vives y cuidas tus relaciones de pareja, familiares, sociales y laborales.',
  ],

  'e-aud-s6': [
    'Un espacio para reflexionar sobre otros aspectos de tu vida. Estas respuestas se consideran por separado.',
  ],

  'f-rad-001-s1': [
    'Explora con mayor profundidad cómo piensas, sientes y actúas en distintos aspectos de tu vida.',
  ],

  'e-per-vision': [
    'La persona que quiero llegar a ser',

    'Tu visión expresa cómo te gustaría vivir y quién quieres llegar a ser. Te ayuda a orientar tus decisiones presentes hacia el futuro que deseas construir.',

    'El timón simboliza la capacidad de elegir tu rumbo y cambiarlo cuando sea necesario.',
  ],

  'e-per-valores': [
    'Los principios que guían mi vida',

    'Tus valores reflejan aquello que consideras importante. Reconocerlos te ayuda a tomar decisiones coherentes con la persona que eres y con quien quieres llegar a ser.',

    'Los pilares representan los principios sobre los que construyes tu vida.',
  ],

  'e-per-estandares': [
    'Lo que elijo sostener cada día',

    'Tus estándares son los compromisos personales que eliges mantener. Te permiten llevar tus valores a la práctica mediante decisiones, acciones y hábitos cotidianos, incluso cuando cambia tu motivación.',

    'La corona de laurel simboliza la excelencia que se construye con constancia.',
  ],

  'e-per-dificultades': [
    'Reconocer lo que me cuesta afrontar',

    'Todos tenemos pensamientos, emociones y comportamientos que nos cuesta reconocer. Este espacio te invita a explorar patrones como la evitación, el autosabotaje o la necesidad de control, y a comprender cómo influyen en tu vida.',

    'La sombra representa aquellos aspectos de nosotros mismos que todavía nos cuesta reconocer o aceptar.',
  ],

  'e-per-ikigai': [
    'Lo que da sentido a mi vida',

    'El IKIGAI te invita a explorar las conexiones entre lo que disfrutas, tus capacidades, lo que puedes aportar y aquello que puede darte sustento. No busca una respuesta perfecta, sino ayudarte a reconocer posibilidades que tengan sentido para ti.',

    'El nudo entrelazado simboliza la conexión entre distintas dimensiones de tu vida.',
  ],

  'e-per-personalidad': [
    'Comprender mi forma de ser',

    'El modelo de los cinco grandes factores de la personalidad, también conocido como Big Five, permite explorar tus tendencias naturales. Comprenderlas puede ayudarte a reconocer tus fortalezas, entender tus dificultades y tomar decisiones que tengan en cuenta tu forma de ser.',

    'La figura humana representa tu individualidad y tu capacidad de seguir creciendo.',
  ],

  'e-per-identidad': [
    'Quién soy y quién quiero llegar a ser',

    'Tu identidad se refleja en cómo te percibes, en las decisiones que tomas y en tu manera de actuar. Explora la relación entre la persona que eres hoy y la que quieres llegar a ser, reconociendo tanto lo que deseas conservar como aquello que quieres transformar.',

    'El cubo representa la coherencia entre lo que piensas, lo que dices y lo que haces.',
  ],
};

export function questionSectionHeading(
  sourceRef: string | null | undefined,
): string | null {
  if (!sourceRef) return null;
  return ORIGIN_HEADING.get(sourceRef) ?? null;
}

export function moduleSectionIntro(
  slug: string | null | undefined,
): string[] | null {
  if (!slug) return null;
  return MODULE_INTRO[slug] ?? null;
}

function sameLine(a: string, b: string): boolean {
  return (
    a.toLocaleLowerCase('es').replace(/\s+/g, ' ').trim() ===
    b.toLocaleLowerCase('es').replace(/\s+/g, ' ').trim()
  );
}

/**
 * Visual hierarchy for module introductions.
 * Presentation copy remains separate from canonical instrument content.
 */
export function moduleIntroParts(
  slug: string | null | undefined,
  catalogIntro: string | null | undefined,
  title: string | null | undefined,
): {
  epigraph: string | null;
  body: string[];
  caption: string | null;
} {
  const section = moduleSectionIntro(slug);
  const catalog = catalogIntro?.trim() || null;
  const heading = (title ?? '').trim();

  if (section && section.length > 0) {
    const [first, ...rest] = section
      .map((line) => line.trim())
      .filter(Boolean);

    const shortLead =
      first.length <= 90 && !first.includes('. ');

    if (shortLead) {
      const caption =
        rest.length > 1 ? rest[rest.length - 1] : null;

      const body = caption ? rest.slice(0, -1) : rest;

      return {
        epigraph: first,
        body,
        caption,
      };
    }

    const caption =
      rest.length > 0 ? rest[rest.length - 1] : null;

    const body = [
      first,
      ...(caption ? rest.slice(0, -1) : rest),
    ];

    return {
      epigraph:
        catalog && heading && !sameLine(catalog, heading)
          ? catalog
          : null,
      body,
      caption,
    };
  }

  if (catalog && (!heading || !sameLine(catalog, heading))) {
    return {
      epigraph: catalog,
      body: [],
      caption: null,
    };
  }

  return {
    epigraph: null,
    body: [],
    caption: null,
  };
}
