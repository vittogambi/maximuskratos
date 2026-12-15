'use client';

import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useAuthSession } from '@/components/auth-session-provider';
import { Button, ButtonLink } from '@/components/ui/Button';
import { PwaInstallCard } from '@/components/pwa/PwaInstallCard';
import styles from './CuentaContent.module.css';
import { AppReveal, useAppEntranceOnce } from '@/components/motion/app-reveal';
import { MOTION_SESSION } from '@/components/motion/tokens';
import { formatAdminDate } from '@/lib/admin-format';
import { fetchMyMembership, type MembershipView } from '@/lib/billing-api';
import { getAccessToken } from '@/lib/auth-storage';
import { canUseMemberProduct, isMemberPreview } from '@/lib/member-access';
import { isEarlyAccessMode } from '@/lib/product-phase';
import { useTrialDays } from '@/lib/use-trial-days';

const STATUS_LABEL: Record<string, string> = {
  TRIAL: 'Período de prueba',
  ACTIVE: 'Activa',
  EXPIRED: 'Expirada',
  CANCELLED: 'Cancelada',
};

export function CuentaContent() {
  const { user, logout } = useAuthSession();
  const trialDays = useTrialDays();
  const subscription = user?.subscription;
  const status = subscription?.status;
  const [commercial, setCommercial] = useState<MembershipView | null>(null);
  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    void fetchMyMembership(token).then(setCommercial).catch(() => setCommercial(null));
  }, [user?.id]);
  const earlyAccess = commercial ? commercial.entitlement.state === 'EARLY_ACCESS' : isEarlyAccessMode();
  /** Trial clock only runs after launch; until then there is no end date to show. */
  const trialPending = status === 'TRIAL' && (earlyAccess || !subscription?.trialEnd);
  const { shouldAnimate: entrance } = useAppEntranceOnce(`${MOTION_SESSION.dashboardEntrance}:cuenta`);

  return (
    <div className="mk-dashboard mk-cuenta">
      <AppReveal className="mk-cuenta-stack" active={entrance}>
      {/* User info */}
      <div className="mk-cuenta-avatar-row">
        <div className="mk-cuenta-avatar">
          {((user as { name?: string | null } | null)?.name?.trim() || user?.email || 'M')[0]?.toUpperCase() ?? 'M'}
        </div>
        <div className={styles.identity}>
          {(user as { name?: string | null } | null)?.name?.trim() ? (
            <p className={styles.memberName}>{(user as { name?: string | null }).name?.trim()}</p>
          ) : null}
          <p className="mk-cuenta-email">{(user?.email ?? '—').replace('@', '\u200b@')}</p>
          <p className="mk-cuenta-role">
            {user?.role === 'ADMIN' ? 'Administrador' : 'Miembro'}
          </p>
        </div>
      </div>

      {/* Subscription */}
      <div className="mk-cuenta-section">
        <p className="mk-section-eyebrow">Suscripción</p>
        <div className="mk-cuenta-info-card">
          <div className="mk-cuenta-info-row">
            <span>Estado</span>
            <span data-status={status ?? 'none'}>
              {trialPending
                ? 'Acceso anticipado'
                : status
                  ? (STATUS_LABEL[status] ?? status)
                  : 'Sin plan en marcha'}
            </span>
          </div>
          {trialPending ? (
            <div className="mk-cuenta-info-row">
              <span>Prueba</span>
              <span>
                {trialDays} días al lanzamiento
              </span>
            </div>
          ) : null}
          {status === 'TRIAL' && !trialPending && subscription?.trialEnd ? (
            <div className="mk-cuenta-info-row">
              <span>Prueba hasta</span>
              <span>{formatAdminDate(subscription.trialEnd)}</span>
            </div>
          ) : null}
          {!earlyAccess && status === 'ACTIVE' && subscription?.currentPeriodEnd && commercial?.display.showNextCharge ? (
            <div className="mk-cuenta-info-row">
              <span>Renovación</span>
              <span>{formatAdminDate(subscription.currentPeriodEnd)}</span>
            </div>
          ) : null}
          {isMemberPreview(user) ? (
            <div className="mk-cuenta-info-row">
              <span>Acceso</span>
              <span>Versión privada de revisión</span>
            </div>
          ) : null}
        </div>
      </div>

      <PwaInstallCard />

      {/* Specialized Account Destinations (Hub) */}
      <div className="mk-cuenta-section">
        <p className="mk-section-eyebrow">Tu cuenta</p>
        <nav className={styles.links} aria-label="Gestión de cuenta">
          <ButtonLink href="/perfil" variant="ghost" className={styles.link}>
            Perfil Maestro
            <ChevronRight size={18} aria-hidden="true" />
          </ButtonLink>
          <ButtonLink href="/cuenta/membresia" variant="ghost" className={styles.link}>
            Membresía y pagos
            <ChevronRight size={18} aria-hidden="true" />
          </ButtonLink>
          <ButtonLink href="/cuenta/notificaciones" variant="ghost" className={styles.link}>
            Notificaciones y horario de silencio
            <ChevronRight size={18} aria-hidden="true" />
          </ButtonLink>
          <ButtonLink href="/bienvenida?repaso=1" variant="ghost" className={styles.link}>
            Conoce Maximus Kratos
            <ChevronRight size={18} aria-hidden="true" />
          </ButtonLink>
        </nav>
      </div>

      {/* Links */}
      <div className="mk-cuenta-section">
        <p className="mk-section-eyebrow">Accesos</p>
        <nav className={styles.links} aria-label="Accesos">
          <ButtonLink href="/precios" variant="ghost" className={styles.link}>
            Ver planes y precios
            <ChevronRight size={18} aria-hidden="true" />
          </ButtonLink>
          {canUseMemberProduct(user) ? (
            <ButtonLink href="/diagnostico/resultado" variant="ghost" className={styles.link}>
              Qué quedó guardado del cuestionario
              <ChevronRight size={18} aria-hidden="true" />
            </ButtonLink>
          ) : null}
          <ButtonLink href="/" variant="ghost" className={styles.link}>
            Sitio público
            <ChevronRight size={18} aria-hidden="true" />
          </ButtonLink>
          <ButtonLink href="/terminos" variant="ghost" className={styles.link}>
            Términos de Servicio
            <ChevronRight size={18} aria-hidden="true" />
          </ButtonLink>
          <ButtonLink href="/privacidad" variant="ghost" className={styles.link}>
            Política de Privacidad
            <ChevronRight size={18} aria-hidden="true" />
          </ButtonLink>
        </nav>
      </div>

      {/* Logout */}
      <div className="mk-cuenta-foot">
        <Button variant="danger" block onClick={() => logout()}>
          Cerrar sesión
        </Button>
        <p className="mk-cuenta-note">Maximus Kratos · {new Date().getFullYear()}</p>
      </div>
      </AppReveal>
    </div>
  );
}
