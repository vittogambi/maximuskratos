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
  sleep: '#8b90d6',
  work: '#7aa0bc',
  sport: '#5ecf8a',
  food: '#e09a62',
  social: '#c489b0',
  learning: '#4eb4c8',
  home: '#a3b06a',
  transit: '#c4a06a',
  care: '#e08a7a',
  money: '#7d9aab',
  leisure: '#6aaf8e',
  metric: '#9aa0aa',
  other: '#9aa0aa',
};

export function typeColor(type: ActivityType): string {
  return TYPE_COLOR[type] ?? TYPE_COLOR.other;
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
