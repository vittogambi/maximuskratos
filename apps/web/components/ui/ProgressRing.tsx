import styles from './ProgressRing.module.css';

export interface ProgressRingProps {
  value: number;
  max: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  showPercent?: boolean;
}

/**
 * Honest SVG progress ring. Renders nothing when denominator (max) is invalid (<= 0)
 * so the UI never fabricates an empty ring or fake 0% without a real denominator.
 */
export function ProgressRing({
  value,
  max,
  size = 76,
  strokeWidth = 5.5,
  label,
  showPercent = true,
}: ProgressRingProps) {
  if (!Number.isFinite(max) || max <= 0) return null;
  const clamped = Math.max(0, Math.min(value, max));
  const ratio = clamped / max;
  const pct = Math.round(ratio * 100);
  const complete = clamped >= max;
  const radius = (size - strokeWidth) / 2 - 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);

  return (
    <div
      className={styles.wrap}
      style={{ width: size, height: size }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <svg className={styles.svg} width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          className={styles.track}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
        />
        <circle
          className={styles.progress}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={complete ? 'var(--color-success, #62c48c)' : 'var(--mk-gold, #ddb878)'}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      {showPercent ? (
        <span className={`${styles.center} ${complete ? styles.centerSuccess : ''}`}>
          {pct}%
        </span>
      ) : null}
    </div>
  );
}
