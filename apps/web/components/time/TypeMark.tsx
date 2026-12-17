import {
  Activity,
  BookOpen,
  Briefcase,
  Car,
  CircleDot,
  Dumbbell,
  HeartHandshake,
  HeartPulse,
  House,
  Moon,
  Sparkles,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';
import type { ActivityType } from '@/lib/life/model';

const ICONS: Record<ActivityType, typeof Moon> = {
  sleep: Moon,
  work: Briefcase,
  sport: Dumbbell,
  food: Utensils,
  social: Users,
  learning: BookOpen,
  home: House,
  transit: Car,
  care: HeartHandshake,
  money: Wallet,
  leisure: Sparkles,
  metric: Activity,
  other: CircleDot,
};

export const TYPE_COLOR: Record<ActivityType, string> = {
  sleep: '#6e70b8',
  work: '#4f7a9a',
  sport: '#3f8a62',
  food: '#b8924a',
  social: '#b56b80',
  learning: '#4e88a3',
  home: '#6f7a5e',
  transit: '#8a6e4e',
  care: '#9a6b90',
  money: '#5a7388',
  leisure: '#5a8a72',
  metric: '#6d717c',
  other: '#6d717c',
};

export function typeColor(type: ActivityType): string {
  return TYPE_COLOR[type] ?? '#6d717c';
}

export function TypeMark({
  type,
  catalogKey,
  size = 18,
}: {
  type: ActivityType;
  catalogKey?: string | null;
  size?: number;
}) {
  const Icon = catalogKey === 'recover' ? HeartPulse : ICONS[type] ?? CircleDot;
  return <Icon size={size} strokeWidth={1.75} aria-hidden="true" />;
}
