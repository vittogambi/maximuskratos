'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { ikigaiApi } from '@/lib/ikigai-api';
import { resolveIkigaiProfileState, type IkigaiProfileState } from './ikigai-profile-state';
import styles from './IkigaiProfileSection.module.css';

const LIST_LIMIT = 20;

export function IkigaiProfileSection({ userId }: { userId?: string | null }) {
  const [loadState, setLoadState] = useState<'loading' | 'error' | 'ready'>('loading');
  const [profile, setProfile] = useState<IkigaiProfileState | null>(null);

  const load = useCallback(() => {
    setLoadState('loading');
    setProfile(null);
    void ikigaiApi
      .listMine(LIST_LIMIT)
      .then((res) => {
        setProfile(resolveIkigaiProfileState(res.sessions ?? []));
        setLoadState('ready');
      })
      .catch(() => {
        setProfile(null);
        setLoadState('error');
      });
  }, []);

  useEffect(() => {
    load();
  }, [load, userId]);

  return (
    <section className={styles.card} aria-labelledby="mk-ikigai-heading">
      <h3 id="mk-ikigai-heading" className={styles.heading}>
        IKIGAI
      </h3>

      {loadState === 'loading' ? (
        <p className={styles.note}>Cargando tu IKIGAI…</p>
      ) : loadState === 'error' ? (
        <>
          <p className={styles.note} role="alert">
            No pudimos leer tu IKIGAI ahora.
          </p>
          <button type="button" className={styles.retry} onClick={load}>
            Reintentar
          </button>
        </>
      ) : profile?.status === 'none' ? (
        <>
          <p className={styles.note}>Descubre qué da sentido a tu día a día.</p>
          <Link href="/ikigai/empezar" className={styles.link}>
            <span>Explorar mi IKIGAI</span>
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </>
      ) : profile?.status === 'in_progress' && profile.inProgressId ? (
        <>
          <p className={styles.status}>En curso</p>
          <Link href={`/ikigai/s/${profile.inProgressId}`} className={styles.link}>
            <span>Continuar</span>
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </>
      ) : profile?.status === 'completed' && profile.completedId ? (
        <>
          <p className={styles.status}>Completado</p>
          <Link href={`/ikigai/s/${profile.completedId}/resultado`} className={styles.link}>
            <span>Ver resultado</span>
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </>
      ) : profile?.status === 'completed_and_in_progress' && profile.inProgressId && profile.completedId ? (
        <>
          <p className={styles.status}>En curso</p>
          <p className={styles.note}>También tienes un resultado anterior disponible.</p>
          <Link href={`/ikigai/s/${profile.inProgressId}`} className={styles.link}>
            <span>Continuar</span>
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
          <Link href={`/ikigai/s/${profile.completedId}/resultado`} className={styles.linkSecondary}>
            <span>Ver resultado</span>
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </>
      ) : (
        <>
          <p className={styles.note}>Descubre qué da sentido a tu día a día.</p>
          <Link href="/ikigai/empezar" className={styles.link}>
            <span>Explorar mi IKIGAI</span>
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </>
      )}
    </section>
  );
}
