'use client';

import Link from 'next/link';

export type TerritoryCode = 'MENTALIDAD' | 'RELACIONES' | 'FINANZAS' | 'SALUD_FISICA';

export const TERRITORY_META: Record<
  TerritoryCode,
  {
    name: string;
    short: string;
    accent: string;
    bgGlow: string;
    borderTint: string;
    tagline: string;
    exploreSummary: string;
  }
> = {
  MENTALIDAD: {
    name: 'Mentalidad',
    short: 'MENTALIDAD',
    accent: '#9c9ee6',
    bgGlow: 'rgba(156, 158, 230, 0.14)',
    borderTint: 'rgba(156, 158, 230, 0.28)',
    tagline: 'Comprende cómo interpretas tu realidad y tomas decisiones.',
    exploreSummary: 'Forma de pensar, sentir y decidir.',
  },
  RELACIONES: {
    name: 'Relaciones',
    short: 'RELACIONES',
    accent: '#d592a9',
    bgGlow: 'rgba(213, 146, 169, 0.14)',
    borderTint: 'rgba(213, 146, 169, 0.28)',
    tagline: 'Explora tus vínculos, cómo te relacionas y qué valoras de ellos.',
    exploreSummary: 'Vínculos que construyes y cuidas.',
  },
  FINANZAS: {
    name: 'Finanzas',
    short: 'FINANZAS',
    accent: '#ddb878',
    bgGlow: 'rgba(221, 184, 120, 0.14)',
    borderTint: 'rgba(221, 184, 120, 0.28)',
    tagline: 'Comprende tu realidad económica y las decisiones que forman parte de ella.',
    exploreSummary: 'Tu relación con el dinero y tus recursos.',
  },
  SALUD_FISICA: {
    name: 'Salud física',
    short: 'SALUD FÍSICA',
    accent: '#7ac99c',
    bgGlow: 'rgba(122, 201, 156, 0.14)',
    borderTint: 'rgba(122, 201, 156, 0.28)',
    tagline: 'Observa cómo cuidas de tu cuerpo y cómo se integra en tu vida.',
    exploreSummary: 'Cuerpo, descanso y bienestar físico.',
  },
};

export function normalizeTerritory(raw: string): TerritoryCode {
  const key = raw.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (key === 'RELACIONES') return 'RELACIONES';
  if (key === 'FINANZAS') return 'FINANZAS';
  if (key === 'SALUD_FISICA' || key === 'SALUD') return 'SALUD_FISICA';
  return 'MENTALIDAD';
}

/**
 * Conceptual 4-dimension personal mandala ("Tú — Una vida integral").
 * Strictly conceptual; never encodes scores, rankings, or well-being levels.
 */
export function LifeMandala({
  explored,
  compact = false,
  activeTerritory,
  onSelect,
  onHover,
}: {
  explored?: Partial<Record<TerritoryCode, boolean>>;
  compact?: boolean;
  activeTerritory?: TerritoryCode | null;
  onSelect?: (code: TerritoryCode) => void;
  onHover?: (code: TerritoryCode | null) => void;
}) {
  const height = compact ? 228 : 254;
  const interactive = Boolean(onSelect);
  const nodeHandlers = (code: TerritoryCode) =>
    interactive
      ? {
          role: 'button' as const,
          tabIndex: 0,
          style: { cursor: 'pointer', outline: 'none' },
          onMouseEnter: () => onHover?.(code),
          onMouseLeave: () => onHover?.(null),
          onFocus: () => onHover?.(code),
          onBlur: () => onHover?.(null),
          onClick: () => onSelect?.(code),
          onKeyDown: (e: React.KeyboardEvent<SVGGElement>) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelect?.(code);
            }
          },
        }
      : {};
  return (
    <svg
      viewBox="0 0 360 264"
      role="img"
      aria-label="Cuatro dimensiones conectadas a tu vida: Mentalidad, Relaciones, Finanzas y Salud física"
      style={{ width: '100%', maxWidth: compact ? '330px' : '360px', height, display: 'block', margin: '0 auto' }}
    >
      {/* Subtle outer orbital ring */}
      <circle cx="180" cy="132" r="78" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1" strokeDasharray="2 5" />

      {/* Connecting axes */}
      <line x1="180" y1="70" x2="180" y2="194" stroke="rgba(255,255,255,0.11)" strokeWidth="1" />
      <line x1="118" y1="132" x2="242" y2="132" stroke="rgba(255,255,255,0.11)" strokeWidth="1" />

      {/* Center core ("Tú") */}
      <circle cx="180" cy="132" r="44" fill="rgba(255,255,255,0.035)" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
      <circle cx="180" cy="132" r="32" fill="rgba(20,22,26,0.9)" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
      <text
        x="180"
        y="129"
        textAnchor="middle"
        fill="#f3f1ed"
        fontSize="19"
        fontWeight="650"
        fontFamily="var(--font-sans, Geist, sans-serif)"
      >
        Tú
      </text>
      <text
        x="180"
        y="145"
        textAnchor="middle"
        fill="#8b909c"
        fontSize="9.5"
        fontFamily="var(--font-sans, Geist, sans-serif)"
      >
        Una vida integral
      </text>

      {/* Top: Mentalidad */}
      <g {...nodeHandlers('MENTALIDAD')}>
        <text x="180" y="22" textAnchor="middle" fill="#9c9ee6" fontSize="11.5" fontWeight="560">
          Mentalidad
        </text>
        <circle
          cx="180"
          cy="52"
          r={activeTerritory === 'MENTALIDAD' ? 20 : 17}
          fill={explored?.MENTALIDAD || activeTerritory === 'MENTALIDAD' ? 'rgba(156,158,230,0.24)' : 'rgba(156,158,230,0.1)'}
          stroke="#9c9ee6"
          strokeWidth={activeTerritory === 'MENTALIDAD' ? 2 : 1.4}
        />
        <circle cx="180" cy="52" r="5" fill="#9c9ee6" />
      </g>

      {/* Right: Relaciones */}
      <g {...nodeHandlers('RELACIONES')}>
        <text x="284" y="136" textAnchor="start" fill="#d592a9" fontSize="11.5" fontWeight="560">
          Relaciones
        </text>
        <circle
          cx="258"
          cy="132"
          r={activeTerritory === 'RELACIONES' ? 20 : 17}
          fill={explored?.RELACIONES || activeTerritory === 'RELACIONES' ? 'rgba(213,146,169,0.24)' : 'rgba(213,146,169,0.1)'}
          stroke="#d592a9"
          strokeWidth={activeTerritory === 'RELACIONES' ? 2 : 1.4}
        />
        <circle cx="258" cy="132" r="5" fill="#d592a9" />
      </g>

      {/* Bottom: Finanzas */}
      <g {...nodeHandlers('FINANZAS')}>
        <text x="180" y="252" textAnchor="middle" fill="#ddb878" fontSize="11.5" fontWeight="560">
          Finanzas
        </text>
        <circle
          cx="180"
          cy="212"
          r={activeTerritory === 'FINANZAS' ? 20 : 17}
          fill={explored?.FINANZAS || activeTerritory === 'FINANZAS' ? 'rgba(221,184,120,0.24)' : 'rgba(221,184,120,0.1)'}
          stroke="#ddb878"
          strokeWidth={activeTerritory === 'FINANZAS' ? 2 : 1.4}
        />
        <circle cx="180" cy="212" r="5" fill="#ddb878" />
      </g>

      {/* Left: Salud física */}
      <g {...nodeHandlers('SALUD_FISICA')}>
        <text x="76" y="129" textAnchor="end" fill="#7ac99c" fontSize="11.5" fontWeight="560">
          Salud
        </text>
        <text x="76" y="143" textAnchor="end" fill="#7ac99c" fontSize="11.5" fontWeight="560">
          física
        </text>
        <circle
          cx="102"
          cy="132"
          r={activeTerritory === 'SALUD_FISICA' ? 20 : 17}
          fill={explored?.SALUD_FISICA || activeTerritory === 'SALUD_FISICA' ? 'rgba(122,201,156,0.24)' : 'rgba(122,201,156,0.1)'}
          stroke="#7ac99c"
          strokeWidth={activeTerritory === 'SALUD_FISICA' ? 2 : 1.4}
        />
        <circle cx="102" cy="132" r="5" fill="#7ac99c" />
      </g>
    </svg>
  );
}

/**
 * Distinct geometric SVG emblem for each of the four MK territories.
 */
export function TerritoryEmblem({ territory }: { territory: TerritoryCode }) {
  if (territory === 'MENTALIDAD') {
    return (
      <svg viewBox="0 0 180 96" aria-hidden="true" style={{ width: '160px', height: '86px', display: 'block', margin: '0 auto' }}>
        <ellipse cx="90" cy="48" rx="70" ry="26" fill="none" stroke="#9c9ee6" strokeWidth="1.4" opacity="0.82" transform="rotate(-18 90 48)" />
        <ellipse cx="90" cy="48" rx="70" ry="26" fill="none" stroke="#9c9ee6" strokeWidth="1.4" opacity="0.82" transform="rotate(18 90 48)" />
        <circle cx="90" cy="48" r="30" fill="none" stroke="#9c9ee6" strokeWidth="1.2" opacity="0.9" />
        <line x1="68" y1="26" x2="112" y2="70" stroke="#9c9ee6" strokeWidth="1.1" opacity="0.65" />
        <line x1="112" y1="26" x2="68" y2="70" stroke="#9c9ee6" strokeWidth="1.1" opacity="0.65" />
        <circle cx="90" cy="48" r="4.5" fill="#9c9ee6" />
      </svg>
    );
  }
  if (territory === 'RELACIONES') {
    return (
      <svg viewBox="0 0 180 96" aria-hidden="true" style={{ width: '160px', height: '86px', display: 'block', margin: '0 auto' }}>
        <circle cx="72" cy="44" r="32" fill="none" stroke="#d592a9" strokeWidth="1.5" opacity="0.85" />
        <circle cx="108" cy="44" r="32" fill="none" stroke="#d592a9" strokeWidth="1.5" opacity="0.85" />
        <circle cx="90" cy="44" r="4.5" fill="#d592a9" />
        <path d="M 40 76 Q 90 92 140 76" fill="none" stroke="#d592a9" strokeWidth="1.4" opacity="0.72" />
      </svg>
    );
  }
  if (territory === 'FINANZAS') {
    return (
      <svg viewBox="0 0 180 96" aria-hidden="true" style={{ width: '160px', height: '86px', display: 'block', margin: '0 auto' }}>
        <path d="M 38 34 L 130 16 L 138 34" fill="none" stroke="#ddb878" strokeWidth="1.4" opacity="0.72" />
        <rect x="34" y="34" width="112" height="50" rx="10" fill="none" stroke="#ddb878" strokeWidth="1.5" opacity="0.9" />
        <line x1="34" y1="50" x2="146" y2="50" stroke="#ddb878" strokeWidth="1.1" opacity="0.55" />
        <rect x="118" y="56" width="28" height="18" rx="4" fill="none" stroke="#ddb878" strokeWidth="1.4" />
        <circle cx="90" cy="59" r="4" fill="#ddb878" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 180 96" aria-hidden="true" style={{ width: '160px', height: '86px', display: 'block', margin: '0 auto' }}>
      <circle cx="90" cy="48" r="36" fill="none" stroke="#7ac99c" strokeWidth="1.5" opacity="0.85" />
      <path
        d="M 28 48 L 62 48 L 73 29 L 85 68 L 96 42 L 106 48 L 152 48"
        fill="none"
        stroke="#7ac99c"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="90" cy="48" r="4" fill="#7ac99c" />
    </svg>
  );
}

/**
 * Editorial Golden Compass for Mi Dirección (/proposito).
 */
export function DirectionCompass({ angleDeg = 0 }: { angleDeg?: number }) {
  const ticks = Array.from({ length: 24 }, (_, idx) => idx * 15);
  return (
    <svg
      viewBox="0 0 160 160"
      aria-hidden="true"
      style={{ width: '124px', height: '124px', display: 'block', margin: '0 auto' }}
    >
      <circle cx="80" cy="80" r="64" fill="rgba(221,184,120,0.04)" stroke="rgba(221,184,120,0.28)" strokeWidth="1.2" />
      <circle cx="80" cy="80" r="42" fill="none" stroke="rgba(221,184,120,0.16)" strokeWidth="1" />
      {ticks.map((deg) => {
        const major = deg % 90 === 0;
        const rad = (deg * Math.PI) / 180;
        const r1 = major ? 54 : 59;
        const r2 = 64;
        return (
          <line
            key={deg}
            x1={80 + Math.cos(rad) * r1}
            y1={80 + Math.sin(rad) * r1}
            x2={80 + Math.cos(rad) * r2}
            y2={80 + Math.sin(rad) * r2}
            stroke="rgba(221,184,120,0.45)"
            strokeWidth={major ? 1.5 : 1}
          />
        );
      })}
      <g
        style={{
          transformOrigin: '80px 80px',
          transform: `rotate(${angleDeg}deg)`,
          transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <polygon points="80,22 92,80 80,72 68,80" fill="#e5c485" />
        <polygon points="80,138 92,80 80,88 68,80" fill="rgba(221,184,120,0.34)" />
        <circle cx="80" cy="80" r="5.5" fill="#f3f1ed" />
      </g>
    </svg>
  );
}

/**
 * Conceptual 4-ring IKIGAI intersection artwork ("Tú" at the center).
 * Strictly visual; never infers or computes an automatic life purpose.
 */
export function IkigaiRings() {
  return (
    <svg
      viewBox="0 0 220 210"
      role="img"
      aria-label="Cuatro círculos conectados alrededor de ti"
      style={{ width: '190px', height: '182px', display: 'block', margin: '0 auto' }}
    >
      <circle cx="84" cy="84" r="56" fill="rgba(156,158,230,0.05)" stroke="#9c9ee6" strokeWidth="1.4" opacity="0.88" />
      <circle cx="136" cy="84" r="56" fill="rgba(213,146,169,0.05)" stroke="#d592a9" strokeWidth="1.4" opacity="0.88" />
      <circle cx="84" cy="128" r="56" fill="rgba(221,184,120,0.05)" stroke="#ddb878" strokeWidth="1.4" opacity="0.88" />
      <circle cx="136" cy="128" r="56" fill="rgba(122,201,156,0.05)" stroke="#7ac99c" strokeWidth="1.4" opacity="0.88" />
      <circle cx="110" cy="106" r="20" fill="rgba(20,22,26,0.92)" stroke="rgba(221,184,120,0.34)" strokeWidth="1" />
      <text
        x="110"
        y="111"
        textAnchor="middle"
        fill="#ddb878"
        fontSize="13.5"
        fontWeight="650"
        fontFamily="var(--font-sans, Geist, sans-serif)"
      >
        Tú
      </text>
    </svg>
  );
}

/**
 * Compact territory shortcut pill used across cross-module bridges.
 */
export function TerritoryPillLink({ territory }: { territory: TerritoryCode }) {
  const meta = TERRITORY_META[territory];
  return (
    <Link
      href={`/ambito/${territory}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '5px 11px',
        borderRadius: '999px',
        border: `1px solid ${meta.borderTint}`,
        background: meta.bgGlow,
        color: meta.accent,
        fontSize: '12px',
        fontWeight: 600,
        textDecoration: 'none',
      }}
    >
      {meta.name}
    </Link>
  );
}
