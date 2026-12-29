import type { MkIconConcept } from '@/components/ui/MkIcon';

export type MemberNavItem = {
  href: string;
  label: string;
  concept: MkIconConcept;
};

/** Destinos de la barra móvil y del tramo principal del escritorio. */
export const MEMBER_NAV_PRIMARY: readonly MemberNavItem[] = [
  { href: '/panel', label: 'Inicio', concept: 'nav.inicio' },
  { href: '/semana', label: 'Semana', concept: 'tool.semana' },
  { href: '/planes', label: 'Planes', concept: 'nav.planes' },
];

/** Destinos del menú Más y del resto del escritorio. Diseñar solo cabe en Más. */
export const MEMBER_NAV_SECONDARY: readonly MemberNavItem[] = [
  { href: '/explorar', label: 'Mi vida', concept: 'nav.mi_vida' },
  { href: '/proposito', label: 'Mi dirección', concept: 'tool.direccion' },
  { href: '/memoria', label: 'Mi recorrido', concept: 'nav.recorrido' },
  { href: '/cuenta', label: 'Cuenta', concept: 'nav.cuenta' },
];

export const MEMBER_NAV_MORE: readonly MemberNavItem[] = [
  { href: '/explorar', label: 'Mi vida', concept: 'nav.mi_vida' },
  { href: '/proposito', label: 'Mi dirección', concept: 'tool.direccion' },
  { href: '/memoria', label: 'Mi recorrido', concept: 'nav.recorrido' },
  { href: '/disenar', label: 'Diseñar', concept: 'tool.disenar' },
  { href: '/cuenta', label: 'Cuenta', concept: 'nav.cuenta' },
];

export const MEMBER_NAV_DESKTOP: readonly MemberNavItem[] = [
  ...MEMBER_NAV_PRIMARY,
  ...MEMBER_NAV_SECONDARY,
];
