/**
 * Asset registry — maps stable keys to public paths.
 * Components reference keys, not raw paths.
 */

function stillSet(base: string, widths: number[], ext: 'avif' | 'webp') {
  return widths.map((width) => `${base}-${width}.${ext} ${width}w`).join(', ');
}

/** Display widths for the auth column (full viewport under 900px, half above). */
const AUTH_STILL_WIDTHS = [640, 960, 1264] as const;
/** Display widths for the IKIGAI welcome figure (column max 38.75rem). */
const IKIGAI_HERO_WIDTHS = [640, 960, 1280] as const;

export const AUTH_STILL_SIZES = '(max-width: 899px) 100vw, 50vw';
export const IKIGAI_HERO_SIZES = '(min-width: 768px) 620px, 100vw';

export const LANDING_IMAGES = {
  statueClean:    '/images/landing/statue-clean.jpg',
  statueCleanAvif: stillSet('/images/landing/statue-clean', [...AUTH_STILL_WIDTHS], 'avif'),
  statueCleanWebp: stillSet('/images/landing/statue-clean', [...AUTH_STILL_WIDTHS], 'webp'),
  statueBroken:   '/images/landing/statue-broken.jpg',
  statueBrokenAvif: stillSet('/images/landing/statue-broken', [...AUTH_STILL_WIDTHS], 'avif'),
  statueBrokenWebp: stillSet('/images/landing/statue-broken', [...AUTH_STILL_WIDTHS], 'webp'),
  statueAligned:  '/images/landing/statue-aligned.jpg',
  statueAlignedAvif: stillSet('/images/landing/statue-aligned', [...AUTH_STILL_WIDTHS], 'avif'),
  statueAlignedWebp: stillSet('/images/landing/statue-aligned', [...AUTH_STILL_WIDTHS], 'webp'),
  /** Hero signature: pre-beam dark still (composition matches beam video). */
  statueBeamDark: '/images/landing/statue-beam-dark.jpg?v=19',
  statueBeamDarkWebp: '/images/landing/statue-beam-dark.webp?v=19',
  statueBeamDarkSm: '/images/landing/statue-beam-dark-sm.jpg?v=19',
  statueBeamDarkSmWebp: '/images/landing/statue-beam-dark-sm.webp?v=19',
  /** Hero signature: illuminated still after beam. Desktop uses lossless HD PNG. */
  statueBeamLit:  '/images/landing/statue-beam-lit.jpg?v=19',
  statueBeamLitHd: '/images/landing/statue-beam-lit-hd.png?v=19',
  statueBeamLitWebp: '/images/landing/statue-beam-lit.webp?v=19',
  statueBeamLitSm: '/images/landing/statue-beam-lit-sm.jpg?v=19',
  statueBeamLitSmWebp: '/images/landing/statue-beam-lit-sm.webp?v=19',
  phase01:        '/images/landing/phase-01.jpg',
  phase02:        '/images/landing/phase-02.jpg',
  phase03:        '/images/landing/phase-03.jpg',
  phase05:        '/images/landing/phase-05.jpg',
  bgArquitecturaSentido: '/images/backgrounds/arquitectura-sentido-columns.png',
  bgMarcoCentral:        '/images/backgrounds/marco-central.png',
  bgAboutSystems:        '/images/backgrounds/about-systems.png',
  eventosHero:           '/images/eventos/hero-council.jpg',
  eventosQuote:          '/images/eventos/quote-brotherhood.jpg',
  contactoHero:          '/images/contacto/hero-listening.jpg',
  ikigaiDiagram:           '/images/ikigai/ikigai-diagram.png',
  ikigaiHero:              '/images/ikigai/ikigai-hero.png',
  ikigaiHeroAvif:          stillSet('/images/ikigai/ikigai-hero', [...IKIGAI_HERO_WIDTHS], 'avif'),
  ikigaiHeroWebp:          stillSet('/images/ikigai/ikigai-hero', [...IKIGAI_HERO_WIDTHS], 'webp'),
  /** Smallest decent fallback if a browser ignores <picture>. Not the 2 MB PNG. */
  ikigaiHeroFallback:      '/images/ikigai/ikigai-hero-960.webp',
} as const;

/** Hero darkness-to-direction beam clip (~3s, cut before fade-back). */
export const LANDING_VIDEO = {
  statueBeam: '/video/statue-beam.mp4?v=19',
} as const;

export type AuthAtmosphereVariant = 'login' | 'register' | 'default';

export const AUTH_ATMOSPHERE: Record<
  AuthAtmosphereVariant,
  {
    src: string;
    avif: string;
    webp: string;
    width: number;
    height: number;
    objectPosition: string;
    quote: string;
  }
> = {
  login: {
    src: '/images/landing/statue-aligned-960.webp',
    avif: LANDING_IMAGES.statueAlignedAvif,
    webp: LANDING_IMAGES.statueAlignedWebp,
    width: 1264,
    height: 848,
    objectPosition: 'center 22%',
    quote: 'El orden precede al poder. Retoma tu construcción.',
  },
  register: {
    src: '/images/landing/statue-broken-960.webp',
    avif: LANDING_IMAGES.statueBrokenAvif,
    webp: LANDING_IMAGES.statueBrokenWebp,
    width: 1264,
    height: 848,
    objectPosition: 'center 26%',
    quote: 'El propósito no se descubre, se construye.',
  },
  default: {
    src: '/images/landing/statue-clean-960.webp',
    avif: LANDING_IMAGES.statueCleanAvif,
    webp: LANDING_IMAGES.statueCleanWebp,
    width: 1264,
    height: 848,
    objectPosition: 'center 20%',
    quote: 'Ningún hombre es libre si no es dueño de sí mismo.',
  },
};
