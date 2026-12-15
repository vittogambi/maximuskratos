'use client';

type Props = {
  component: string;
  size?: number;
  active?: boolean;
};

/**
 * Minimal conceptual SVG emblems for the 9 canonical Human Mastery Purpose Sheet components.
 * Represent themes conceptually; never depict scores, maturity levels, or psychological results.
 */
function normalizePurposeKey(raw: string): string {
  const k = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (k.includes('heritage') || k.includes('origen') || k.includes('linaje')) return 'heritage';
  if (k.includes('vision')) return 'vision';
  if (k.includes('value') || k.includes('valor')) return 'values';
  if (k.includes('standard') || k.includes('estandar')) return 'standards';
  if (k.includes('identi')) return 'identity';
  if (k.includes('difficult') || k.includes('dificult') || k.includes('recurso')) return 'difficulties';
  if (k.includes('personal')) return 'personality';
  if (k.includes('ikigai') || k.includes('proposito')) return 'ikigai';
  return 'seal';
}

export function PurposeEmblem({ component, size = 36, active = false }: Props) {
  const kind = normalizePurposeKey(component);
  const stroke = active ? '#ddb878' : 'rgba(244, 241, 234, 0.72)';
  const accent = active ? '#e9ce99' : 'rgba(221, 184, 120, 0.58)';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      style={{ display: 'block', flexShrink: 0 }}
    >
      {kind === 'heritage' ? (
        <>
          <path d="M20 8V22" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M20 22C20 27 14 28 10 33" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M20 22C20 27 26 28 30 33" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M20 22V34" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="20" cy="8" r="2.5" fill={accent} />
        </>
      ) : kind === 'vision' ? (
        <>
          <line x1="6" y1="26" x2="34" y2="26" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" />
          <path d="M10 26C12 18 16 14 20 14C24 14 28 18 30 26" stroke={accent} strokeWidth="1.5" />
          <circle cx="20" cy="14" r="2.5" fill={accent} />
        </>
      ) : kind === 'values' ? (
        <>
          <polygon points="20,6 32,20 20,34 8,20" stroke={stroke} strokeWidth="1.4" />
          <polygon points="20,13 26,20 20,27 14,20" stroke={accent} strokeWidth="1.4" />
          <circle cx="20" cy="20" r="2" fill={accent} />
        </>
      ) : kind === 'standards' ? (
        <>
          <line x1="8" y1="12" x2="32" y2="12" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
          <line x1="8" y1="20" x2="28" y2="20" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" />
          <line x1="8" y1="28" x2="22" y2="28" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="31" cy="28" r="2.2" fill={accent} />
        </>
      ) : kind === 'identity' ? (
        <>
          <circle cx="20" cy="20" r="13" stroke={stroke} strokeWidth="1.2" strokeDasharray="3 3" />
          <circle cx="20" cy="20" r="8.5" stroke={accent} strokeWidth="1.4" />
          <circle cx="20" cy="20" r="3.5" fill={accent} />
        </>
      ) : kind === 'difficulties' ? (
        <>
          <path d="M8 31L16 20L24 25L32 10" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="32" cy="10" r="2.4" fill={accent} />
          <circle cx="16" cy="20" r="2" fill={stroke} />
        </>
      ) : kind === 'personality' ? (
        <>
          <rect x="8" y="8" width="10" height="10" rx="2.5" stroke={stroke} strokeWidth="1.4" />
          <circle cx="27" cy="13" r="5" stroke={accent} strokeWidth="1.4" />
          <circle cx="13" cy="27" r="5" stroke={accent} strokeWidth="1.4" />
          <rect x="22" y="22" width="10" height="10" rx="2.5" stroke={stroke} strokeWidth="1.4" />
        </>
      ) : kind === 'ikigai' ? (
        <>
          <circle cx="20" cy="14" r="7.5" stroke={accent} strokeWidth="1.3" />
          <circle cx="20" cy="26" r="7.5" stroke={stroke} strokeWidth="1.3" />
          <circle cx="14" cy="20" r="7.5" stroke={stroke} strokeWidth="1.3" />
          <circle cx="26" cy="20" r="7.5" stroke={accent} strokeWidth="1.3" />
        </>
      ) : (
        /* seal / footprint */
        <>
          <circle cx="20" cy="20" r="3" fill={accent} />
          <circle cx="20" cy="20" r="7.5" stroke={accent} strokeWidth="1.3" />
          <circle cx="20" cy="20" r="12.5" stroke={stroke} strokeWidth="1.15" opacity="0.7" />
        </>
      )}
    </svg>
  );
}
