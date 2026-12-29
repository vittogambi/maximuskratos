'use client';

import type { ComponentType, SVGProps } from 'react';
import type { LucideIcon, LucideProps } from 'lucide-react';
import {
  BookOpen,
  Brain,
  Calculator,
  CalendarCheck,
  CalendarDays,
  Clock,
  Compass,
  Footprints,
  HeartHandshake,
  HeartPulse,
  History,
  House,
  Lightbulb,
  ListChecks,
  ListTodo,
  Map,
  MessageCircle,
  Moon,
  PencilLine,
  PiggyBank,
  Repeat,
  RotateCcw,
  Route,
  ScanFace,
  ShieldCheck,
  Signpost,
  SlidersHorizontal,
  Target,
  UserCheck,
  UsersRound,
  Utensils,
  Wallet,
} from 'lucide-react';
import { LucideAnchor } from '@/components/icons/lucide/anchor';
import { LucideBrain } from '@/components/icons/lucide/brain';
import { LucideColumns } from '@/components/icons/lucide/columns';
import { LucideFingerprint } from '@/components/icons/lucide/fingerprint';
import { LucideFlame } from '@/components/icons/lucide/flame';
import { LucideHelm } from '@/components/icons/lucide/helm';
import { LucideIkigai } from '@/components/icons/lucide/ikigai';
import { LucideLaurelWreath } from '@/components/icons/lucide/laurel-wreath';
import { LucideMuscles } from '@/components/icons/lucide/muscles';
import { LucideRubik } from '@/components/icons/lucide/rubik';
import { LucideShadow } from '@/components/icons/lucide/shadow';

/**
 * Niveles iconográficos de Maximus Kratos:
 * - Nivel 1: Símbolos originales de marca y metodología (preservación estricta).
 * - Nivel 2: Iconografía operativa de controles y herramientas (Lucide).
 * - Nivel 3: Iconografía específica de planes y enfoques cuando no existe símbolo original.
 */
export type MkIconLevel = 1 | 2 | 3;

export type MkIconConcept =
  | 'pillar.espiritu'
  | 'pillar.mente'
  | 'pillar.cuerpo'
  | 'territory.mentalidad'
  | 'territory.relaciones'
  | 'territory.finanzas'
  | 'territory.salud_fisica'
  | 'purpose.heritage'
  | 'purpose.vision'
  | 'purpose.values'
  | 'purpose.standards'
  | 'purpose.identity'
  | 'purpose.difficulties'
  | 'purpose.personality'
  | 'purpose.ikigai'
  | 'purpose.footprint'
  | 'tool.perfil'
  | 'tool.direccion'
  | 'tool.proposito'
  | 'tool.planes'
  | 'tool.semana'
  | 'tool.recorrido'
  | 'tool.ikigai'
  | 'tool.disenar'
  | 'tool.accion'
  | 'tool.revision'
  | 'tool.aprendizaje'
  | 'tool.resultado'
  | 'tool.idea'
  | 'tool.exploracion'
  | 'tool.estrategia'
  | 'tool.dedicacion'
  | 'tool.cuidado'
  | 'nav.inicio'
  | 'nav.planes'
  | 'nav.mi_vida'
  | 'nav.recorrido'
  | 'nav.cuenta'
  | 'plan.organizacion'
  | 'plan.proteccion'
  | 'plan.postergacion'
  | 'plan.decisiones'
  | 'plan.constancia'
  | 'plan.entorno'
  | 'plan.relaciones'
  | 'plan.vinculos'
  | 'plan.ahorro'
  | 'plan.presupuesto'
  | 'plan.descanso'
  | 'plan.alimentacion'
  | 'plan.movimiento'
  | 'plan.retomar';

type MkSvgComponent = ComponentType<SVGProps<SVGSVGElement>>;

export interface MkIconEntry {
  Icon: LucideIcon | MkSvgComponent;
  isOriginalMk?: boolean;
  level: MkIconLevel;
  label: string;
  verb?: string;
  source?: string;
}

export const MK_ICON_REGISTRY: Record<MkIconConcept, MkIconEntry> = {
  // Nivel 1 — Pilares originales (apps/web/lib/mk-system.ts)
  'pillar.espiritu': {
    Icon: LucideFlame,
    isOriginalMk: true,
    level: 1,
    label: 'Espíritu',
    verb: 'Orienta',
    source: 'components/icons/lucide/flame.tsx',
  },
  'pillar.mente': {
    Icon: LucideBrain,
    isOriginalMk: true,
    level: 1,
    label: 'Mente',
    verb: 'Diseña',
    source: 'components/icons/lucide/brain.tsx',
  },
  'pillar.cuerpo': {
    Icon: LucideMuscles,
    isOriginalMk: true,
    level: 1,
    label: 'Cuerpo',
    verb: 'Materializa',
    source: 'components/icons/lucide/muscles.tsx',
  },

  // Nivel 1 — Ámbitos semánticos unificados (brain, users-round, wallet, heart-pulse)
  'territory.mentalidad': {
    Icon: Brain,
    level: 1,
    label: 'Mentalidad',
  },
  'territory.relaciones': {
    Icon: UsersRound,
    level: 1,
    label: 'Relaciones',
  },
  'territory.finanzas': {
    Icon: Wallet,
    level: 1,
    label: 'Finanzas',
  },
  'territory.salud_fisica': {
    Icon: HeartPulse,
    level: 1,
    label: 'Salud física',
  },

  // Nivel 1 — Nueve componentes originales de la Hoja de propósito
  'purpose.heritage': {
    Icon: LucideAnchor,
    isOriginalMk: true,
    level: 1,
    label: 'Nombre, apellido y linaje',
    source: 'components/icons/lucide/anchor.tsx',
  },
  'purpose.vision': {
    Icon: LucideHelm,
    isOriginalMk: true,
    level: 1,
    label: 'Visión',
    source: 'components/icons/lucide/helm.tsx',
  },
  'purpose.values': {
    Icon: LucideColumns,
    isOriginalMk: true,
    level: 1,
    label: 'Valores',
    source: 'components/icons/lucide/columns.tsx',
  },
  'purpose.standards': {
    Icon: LucideLaurelWreath,
    isOriginalMk: true,
    level: 1,
    label: 'Estándares',
    source: 'components/icons/lucide/laurel-wreath.tsx',
  },
  'purpose.identity': {
    Icon: LucideRubik,
    isOriginalMk: true,
    level: 1,
    label: 'Identidad',
    source: 'components/icons/lucide/rubik.tsx',
  },
  'purpose.difficulties': {
    Icon: LucideShadow,
    isOriginalMk: true,
    level: 1,
    label: 'Dificultades',
    source: 'components/icons/lucide/shadow.tsx',
  },
  'purpose.personality': {
    Icon: LucideBrain,
    isOriginalMk: true,
    level: 1,
    label: 'Factores de la personalidad',
    source: 'components/icons/lucide/brain.tsx',
  },
  'purpose.ikigai': {
    Icon: LucideIkigai,
    isOriginalMk: true,
    level: 1,
    label: 'Ikigai',
    source: 'components/icons/lucide/ikigai.tsx',
  },
  'purpose.footprint': {
    Icon: LucideFingerprint,
    isOriginalMk: true,
    level: 1,
    label: 'Huella Personal',
    source: 'components/icons/lucide/fingerprint.tsx',
  },

  // Nivel 1 — Símbolos metodológicos de herramientas principales
  'tool.direccion': {
    Icon: LucideHelm,
    isOriginalMk: true,
    level: 1,
    label: 'Dirección',
    source: 'components/icons/lucide/helm.tsx',
  },
  'tool.ikigai': {
    Icon: LucideIkigai,
    isOriginalMk: true,
    level: 1,
    label: 'IKIGAI',
    source: 'components/icons/lucide/ikigai.tsx',
  },

  // Nivel 2 — Iconografía operativa y herramientas
  'tool.perfil': { Icon: ScanFace, level: 2, label: 'Perfil Maestro' },
  'tool.proposito': { Icon: BookOpen, level: 2, label: 'Hoja de propósito' },
  'tool.planes': { Icon: Route, level: 2, label: 'Planes' },
  'tool.semana': { Icon: CalendarDays, level: 2, label: 'Semana' },
  'tool.recorrido': { Icon: History, level: 2, label: 'Mi recorrido' },
  'tool.disenar': { Icon: PencilLine, level: 2, label: 'Diseñar' },
  'tool.accion': { Icon: ListChecks, level: 2, label: 'Acción' },
  'tool.revision': { Icon: CalendarCheck, level: 2, label: 'Revisión' },
  'tool.aprendizaje': { Icon: Compass, level: 2, label: 'Aprendizaje' },
  'tool.resultado': { Icon: Target, level: 2, label: 'Resultado' },
  'tool.idea': { Icon: Lightbulb, level: 2, label: 'Idea' },
  'tool.exploracion': { Icon: Map, level: 2, label: 'Exploración' },
  'tool.estrategia': { Icon: Route, level: 2, label: 'Estrategia' },
  'tool.dedicacion': { Icon: Clock, level: 2, label: 'Dedicación' },
  'tool.cuidado': { Icon: ShieldCheck, level: 2, label: 'Cuidado' },

  // Destinos principales compartidos entre escritorio y móvil
  'nav.inicio': { Icon: House, level: 2, label: 'Inicio' },
  'nav.planes': { Icon: Route, level: 2, label: 'Planes' },
  'nav.mi_vida': { Icon: Compass, level: 2, label: 'Mi vida' },
  'nav.recorrido': { Icon: History, level: 2, label: 'Mi recorrido' },
  'nav.cuenta': { Icon: UserCheck, level: 2, label: 'Cuenta' },

  // Nivel 3 — Iconografía específica de planes y enfoques
  'plan.organizacion': { Icon: CalendarCheck, level: 3, label: 'Organización semanal' },
  'plan.proteccion': { Icon: ShieldCheck, level: 3, label: 'Protección de tiempo' },
  'plan.postergacion': { Icon: ListTodo, level: 3, label: 'Postergación' },
  'plan.decisiones': { Icon: Signpost, level: 3, label: 'Decisiones' },
  'plan.constancia': { Icon: Repeat, level: 3, label: 'Constancia' },
  'plan.entorno': { Icon: SlidersHorizontal, level: 3, label: 'Entorno' },
  'plan.relaciones': { Icon: MessageCircle, level: 3, label: 'Relaciones' },
  'plan.vinculos': { Icon: HeartHandshake, level: 3, label: 'Vínculos' },
  'plan.ahorro': { Icon: PiggyBank, level: 3, label: 'Ahorro' },
  'plan.presupuesto': { Icon: Calculator, level: 3, label: 'Presupuesto' },
  'plan.descanso': { Icon: Moon, level: 3, label: 'Descanso' },
  'plan.alimentacion': { Icon: Utensils, level: 3, label: 'Alimentación' },
  'plan.movimiento': { Icon: Footprints, level: 3, label: 'Movimiento' },
  'plan.retomar': { Icon: RotateCcw, level: 3, label: 'Retomar' },
};

export function pillarIconConcept(pillar: string): MkIconConcept {
  if (pillar === 'ESPIRITU') return 'pillar.espiritu';
  if (pillar === 'MENTE') return 'pillar.mente';
  return 'pillar.cuerpo';
}

export type TerritoryKey = 'MENTALIDAD' | 'RELACIONES' | 'FINANZAS' | 'SALUD_FISICA';

export interface TerritoryIdentity {
  code: TerritoryKey;
  label: string;
  concept: MkIconConcept;
  color: string;
  bg: string;
}

export const TERRITORY_IDENTITY: Record<TerritoryKey, TerritoryIdentity> = {
  MENTALIDAD: {
    code: 'MENTALIDAD',
    label: 'Mentalidad',
    concept: 'territory.mentalidad',
    color: 'var(--mk-lavender)',
    bg: 'rgba(171, 165, 228, 0.14)',
  },
  RELACIONES: {
    code: 'RELACIONES',
    label: 'Relaciones',
    concept: 'territory.relaciones',
    color: 'var(--mk-rose)',
    bg: 'rgba(214, 160, 180, 0.14)',
  },
  FINANZAS: {
    code: 'FINANZAS',
    label: 'Finanzas',
    concept: 'territory.finanzas',
    color: 'var(--mk-gold)',
    bg: 'rgba(217, 184, 123, 0.14)',
  },
  SALUD_FISICA: {
    code: 'SALUD_FISICA',
    label: 'Salud física',
    concept: 'territory.salud_fisica',
    color: 'var(--mk-health)',
    bg: 'rgba(61, 154, 136, 0.14)',
  },
};

export function territoryIdentity(territory: string | null | undefined): TerritoryIdentity {
  const key = (territory ?? '').toUpperCase();
  if (key === 'RELACIONES') return TERRITORY_IDENTITY.RELACIONES;
  if (key === 'FINANZAS') return TERRITORY_IDENTITY.FINANZAS;
  if (key === 'SALUD_FISICA') return TERRITORY_IDENTITY.SALUD_FISICA;
  return TERRITORY_IDENTITY.MENTALIDAD;
}

/** Player chrome. Null when the association is missing or unknown. Never falls back to Mentalidad. */
export function knownTerritoryIdentity(territory: string | null | undefined): TerritoryIdentity | null {
  const key = (territory ?? '').toUpperCase();
  if (key === 'MENTALIDAD' || key === 'RELACIONES' || key === 'FINANZAS' || key === 'SALUD_FISICA') {
    return TERRITORY_IDENTITY[key];
  }
  return null;
}

export function territoryIconConcept(territory: string | null | undefined): MkIconConcept {
  return territoryIdentity(territory).concept;
}

export function purposeComponentIconConcept(key: string): MkIconConcept {
  switch (key) {
    case 'heritage':
    case 'origen':
      return 'purpose.heritage';
    case 'vision':
      return 'purpose.vision';
    case 'values':
    case 'valores':
      return 'purpose.values';
    case 'standards':
    case 'estandares':
      return 'purpose.standards';
    case 'identity':
    case 'identidad':
      return 'purpose.identity';
    case 'difficulties':
    case 'dificultades':
      return 'purpose.difficulties';
    case 'personality':
    case 'personalidad':
      return 'purpose.personality';
    case 'ikigai':
      return 'purpose.ikigai';
    case 'seal':
    case 'footprint':
    case 'huella':
      return 'purpose.footprint';
    default:
      return 'tool.proposito';
  }
}

export function goalIconConcept(goalId: string | null | undefined, territory?: string | null): MkIconConcept {
  switch (goalId) {
    case 'organizar':
      return 'plan.organizacion';
    case 'avanzar':
      return 'plan.postergacion';
    case 'sostener':
    case 'habito':
      return 'plan.constancia';
    case 'responder':
    case 'rumbo':
      return 'plan.decisiones';
    case 'pareja':
      return 'plan.vinculos';
    case 'familia':
    case 'circulo':
    case 'trabajo':
      return 'plan.relaciones';
    case 'margen':
    case 'ahorro':
      return 'plan.ahorro';
    case 'gastos':
    case 'deudas':
    case 'plan':
      return 'plan.presupuesto';
    case 'entrenar':
      return 'plan.movimiento';
    case 'comer':
      return 'plan.alimentacion';
    case 'dormir':
      return 'plan.descanso';
    default:
      return territoryIconConcept(territory);
  }
}

export function templateIconConcept(code: string, territory?: string | null): MkIconConcept {
  const upper = code.toUpperCase();
  if (upper.startsWith('MEN-A')) return 'plan.organizacion';
  if (upper.startsWith('MEN-B')) return 'plan.proteccion';
  if (upper.startsWith('MEN-C')) return 'plan.postergacion';
  if (upper.startsWith('MEN-D')) return 'plan.entorno';
  if (upper.startsWith('MEN-E')) return 'plan.constancia';
  if (upper.startsWith('MEN-F')) return 'plan.decisiones';
  if (upper.startsWith('REL-')) return 'plan.relaciones';
  if (upper.startsWith('FIN-A')) return 'plan.presupuesto';
  if (upper.startsWith('FIN-B')) return 'plan.ahorro';
  if (upper.startsWith('FIN-C')) return 'plan.presupuesto';
  if (upper.startsWith('SAL-A')) return 'plan.movimiento';
  if (upper.startsWith('SAL-B')) return 'plan.alimentacion';
  if (upper.startsWith('SAL-C')) return 'plan.descanso';
  return territoryIconConcept(territory);
}

export interface MkIconProps extends Omit<LucideProps, 'ref'> {
  concept: MkIconConcept;
}

export function MkIcon({
  concept,
  size = 18,
  style,
  className,
  'aria-hidden': ariaHidden = true,
  ...rest
}: MkIconProps) {
  const entry = MK_ICON_REGISTRY[concept];
  if (entry.isOriginalMk) {
    const OriginalIcon = entry.Icon as MkSvgComponent;
    return (
      <OriginalIcon
        className={className}
        style={{ width: size, height: size, flexShrink: 0, ...style }}
        aria-hidden={ariaHidden}
        {...(rest as SVGProps<SVGSVGElement>)}
      />
    );
  }
  const LucideComp = entry.Icon as LucideIcon;
  return <LucideComp size={size} className={className} style={style} aria-hidden={ariaHidden} {...rest} />;
}
