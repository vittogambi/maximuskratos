'use client';

import { Button, ButtonLink } from '@/components/ui/Button';
import type { ComposedAction } from '@/features/profile/master-profile-compose';
import styles from './ProfileHero.module.css';

export type ProfileHeroProps = {
  headline: string;
  headlineVariant: 'editorial' | 'personal';
  support: string;
  readOnlyNote: string | null;
  primary: ComposedAction;
  secondary: { label: string; href: string } | null;
  hidePrimaryAction?: boolean;
  savingCut?: boolean;
  onSaveCut?: () => void;
  cutMessage?: string | null;
  cutError?: string | null;
};

export function ProfileHero({
  headline,
  headlineVariant,
  support,
  readOnlyNote,
  primary,
  secondary,
  hidePrimaryAction = false,
  savingCut = false,
  onSaveCut,
  cutMessage,
  cutError,
}: ProfileHeroProps) {
  const showActions = !hidePrimaryAction || Boolean(secondary);

  return (
    <header className={styles.hero}>
      <h2 className={headlineVariant === 'editorial' ? styles.headlineEditorial : styles.headlinePersonal}>
        {headline}
      </h2>
      <p className={styles.support}>{support}</p>
      {readOnlyNote ? (
        <p className={styles.readOnly} role="status">
          {readOnlyNote}
        </p>
      ) : null}
      {showActions ? (
        <div className={styles.actions}>
          {!hidePrimaryAction ? (
            primary.kind === 'save-cut' ? (
              <Button variant="primary" size="lg" block loading={savingCut} onClick={onSaveCut}>
                {primary.label}
              </Button>
            ) : (
              <ButtonLink variant="primary" size="lg" block href={primary.href ?? '/perfil'}>
                {primary.label}
              </ButtonLink>
            )
          ) : null}
          {secondary ? (
            <ButtonLink variant="secondary" href={secondary.href}>
              {secondary.label}
            </ButtonLink>
          ) : null}
        </div>
      ) : null}
      {cutMessage ? (
        <p className={styles.status} role="status">
          {cutMessage}
        </p>
      ) : null}
      {cutError ? (
        <p className={styles.error} role="alert">
          {cutError}
        </p>
      ) : null}
    </header>
  );
}
