'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { AuthCta } from '@/features/auth/auth-cta';
import { ScrollStaggerContainer, StaggerItem } from '@/components/motion/stagger';
import { MOTION_DISTANCE, MOTION_STAGGER } from '@/components/motion/tokens';
import { cn } from '@/lib/utils/cn';
import { LANDING_PRIMARY_CTA, SUBPAGE_PRIMARY_CTA } from '@/lib/landing-copy';

type SubpageCtaProps = {
  eyebrow?: string;
  title?: string;
  lead?: string;
  leadMobile?: string;
  ctaLabel?: string;
  ctaHref?: string;
  className?: string;
  /** Contenido extra bajo el CTA (p. ej. link de retorno). */
  children?: ReactNode;
};

/**
 * Cierre compartido de subpáginas públicas: invitación al acceso anticipado o al diagnóstico.
 */
export function SubpageCta({
  eyebrow = 'MK · PRIMER PASO',
  title = SUBPAGE_PRIMARY_CTA.title,
  lead = SUBPAGE_PRIMARY_CTA.lead,
  leadMobile,
  ctaLabel = LANDING_PRIMARY_CTA.labelAlt,
  ctaHref,
  className,
  children,
}: SubpageCtaProps) {
  const shortLead =
    leadMobile ??
    (lead === SUBPAGE_PRIMARY_CTA.lead && 'leadMobile' in SUBPAGE_PRIMARY_CTA
      ? SUBPAGE_PRIMARY_CTA.leadMobile
      : undefined);

  return (
    <section className={cn('ag-section-inner ag-sistema-cta', className)}>
      <div className="ag-container">
        <ScrollStaggerContainer
          className="ag-sistema-cta__inner text-center"
          stagger={MOTION_STAGGER.base}
          itemCount={children ? 4 : 3}
        >
          <StaggerItem distance={MOTION_DISTANCE.md}>
            <p className="hud-text text-action-red">{eyebrow}</p>
          </StaggerItem>
          <StaggerItem distance={MOTION_DISTANCE.hero}>
            <h2 className="ag-sistema-cta__title ag-type-section text-white">{title}</h2>
          </StaggerItem>
          <StaggerItem distance={MOTION_DISTANCE.md} className="ag-sistema-cta__actions">
            <p className="ag-sistema-cta__lead font-body-md text-center">
              {shortLead ? (
                <>
                  <span className="ag-sistema-cta__lead--full">{lead}</span>
                  <span className="ag-sistema-cta__lead--short">{shortLead}</span>
                </>
              ) : (
                lead
              )}
            </p>
            {ctaHref ? (
              <Link href={ctaHref} className="ag-btn-cta font-label-lg">
                {ctaLabel}
              </Link>
            ) : (
              <AuthCta href={LANDING_PRIMARY_CTA.href} className="ag-btn-cta font-label-lg">
                {ctaLabel}
              </AuthCta>
            )}
          </StaggerItem>
          {children ? (
            <StaggerItem distance={MOTION_DISTANCE.sm}>{children}</StaggerItem>
          ) : null}
        </ScrollStaggerContainer>
      </div>
    </section>
  );
}
