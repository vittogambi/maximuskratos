'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { Logo } from '@/components/logo';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { EXIT_BODY, EXIT_LEAVE, EXIT_STAY, EXIT_TITLE, REVIEW_LABEL, BACK_LABEL } from '@/lib/ikigai-ui/copy';

export type IkigaiStopState = 'done' | 'current' | 'todo';

/** Stops of the whole experience: four lenses, conectar, contrastar, mapa. */
export const TRACK_LENGTH = 7;

export function trackStops(position: number): IkigaiStopState[] {
  return Array.from({ length: TRACK_LENGTH }, (_, index) =>
    index < position ? 'done' : index === position ? 'current' : 'todo',
  );
}

export function IkigaiTrack({ stops, label }: { stops: IkigaiStopState[]; label?: string }) {
  const position = stops.indexOf('current');
  const at = position < 0 ? stops.filter((stop) => stop === 'done').length : position + 1;
  return (
    <div
      className="ik-track"
      role="progressbar"
      aria-label={label ? `Progreso de ${label}` : 'Progreso de IKIGAI'}
      aria-valuemin={1}
      aria-valuemax={stops.length}
      aria-valuenow={at}
      aria-valuetext={`${label ?? 'Mapa'}, tramo ${at} de ${stops.length}`}
    >
      {stops.map((state, index) => (
        <span key={index} className={`ik-track__stop is-${state}`} aria-hidden />
      ))}
    </div>
  );
}

export function IkigaiShell({
  moment,
  momentStep,
  stops,
  banner,
  onRetry,
  retryLabel = 'Reintentar',
  onExit,
  exitLabel = 'Salir',
  confirmExit = false,
  onBack,
  backText,
  backHref,
  backLabel,
  actions,
  ctaHint,
  stackActions = false,
  variant = 'flow',
  children,
}: {
  moment?: string;
  momentStep?: string;
  stops?: IkigaiStopState[];
  banner?: string | null;
  onRetry?: () => void;
  retryLabel?: string;
  onExit?: () => void;
  exitLabel?: string;
  confirmExit?: boolean;
  onBack?: () => void;
  backText?: string;
  /** Pantalla inicial: enlace de retorno editorial (sustituye Salir). */
  backHref?: string;
  backLabel?: string;
  actions?: ReactNode;
  ctaHint?: string | null;
  stackActions?: boolean;
  variant?: 'flow' | 'start';
  children: ReactNode;
}) {
  const [exitOpen, setExitOpen] = useState(false);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    function sync() {
      const viewport = window.visualViewport;
      if (!viewport) return;
      document.documentElement.style.setProperty('--ik-vvh', `${viewport.height}px`);
    }
    vv.addEventListener('resize', sync);
    sync();
    return () => vv.removeEventListener('resize', sync);
  }, []);

  const isStart = variant === 'start';
  const exitHandler = onExit ?? (() => undefined);

  return (
    <div className="ik-shell" data-mk-surface="ikigai" data-variant={variant}>
      {banner ? (
        <div className="ik-banner" role="alert">
          <span>{banner}</span>
          {onRetry ? (
            <Button variant="ghost" onClick={onRetry}>
              {retryLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
      <header className={`ik-top${isStart ? ' ik-top--start' : ''}`}>
        <div className="ik-top__lead">
          {onBack ? (
            <Button variant="ghost" onClick={onBack} aria-label={backText ? `Volver a ${backText.toLowerCase()}` : BACK_LABEL}>
              <ChevronLeft size={18} aria-hidden="true" />
              {backText ? <span className="ik-back__text">{backText}</span> : null}
            </Button>
          ) : isStart && backHref ? (
            <Link href={backHref} className="ik-start-back">
              <ChevronLeft size={18} aria-hidden="true" />
              <span>{backLabel ?? 'Volver'}</span>
            </Link>
          ) : null}
          {!isStart ? (
            <p className="ik-top__id">
              <Logo size="sm" markOnly className="ik-brand" />
              {moment ? (
                <span className="ik-moment">
                  {moment}
                  {momentStep ? <span className="ik-moment__step">{momentStep}</span> : null}
                </span>
              ) : null}
            </p>
          ) : null}
        </div>
        {isStart ? (
          <span className="ik-start-mark" aria-hidden="true">
            IKIGAI
          </span>
        ) : (
          <Button variant="ghost" onClick={() => (confirmExit ? setExitOpen(true) : exitHandler())}>
            {exitLabel}
          </Button>
        )}
      </header>
      {!isStart ? (
        <div className="ik-status">
          {stops ? <IkigaiTrack stops={stops} label={moment} /> : null}
          <p className="ik-review">{REVIEW_LABEL}</p>
        </div>
      ) : null}
      <main className="ik-main">{children}</main>
      {actions && !isStart ? (
        <div className="ik-cta">
          {ctaHint ? <p className="ik-cta__hint">{ctaHint}</p> : null}
          <div className={`ik-cta-bar${stackActions ? ' ik-cta-bar--stack' : ''}`}>{actions}</div>
        </div>
      ) : null}
      <BottomSheet
        open={exitOpen}
        onOpenChange={setExitOpen}
        title={EXIT_TITLE}
        description={EXIT_BODY}
        actions={
          <>
            <Button variant="primary" size="lg" onClick={() => setExitOpen(false)}>
              {EXIT_STAY}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setExitOpen(false);
                exitHandler();
              }}
            >
              {EXIT_LEAVE}
            </Button>
          </>
        }
      />
    </div>
  );
}
