import type { ReactNode } from 'react';

type Props = {
  back?: ReactNode;
  eyebrow?: string;
  title: string;
  intro?: string;
  className?: string;
  /** El asistente dibuja su propio encabezado. */
  bare?: boolean;
  children: ReactNode;
};

export function MemberPage({ back, eyebrow, title, intro, className, bare = false, children }: Props) {
  return (
    <div className={['mk-m-page', className].filter(Boolean).join(' ')}>
      {bare ? null : back}
      {bare ? null : eyebrow ? <p className="mk-m-eyebrow">{eyebrow}</p> : null}
      {bare ? null : <h1 className="mk-m-title">{title}</h1>}
      {bare ? null : intro ? <p className="mk-m-intro">{intro}</p> : null}
      {children}
    </div>
  );
}
