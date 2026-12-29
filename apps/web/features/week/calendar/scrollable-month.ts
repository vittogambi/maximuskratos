import { shiftMonthIso } from '@/lib/calendar-summary-api';

export const SCROLL_MONTH_RADIUS = 18;

export function monthStartIso(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

export function monthListAround(centerIso: string, radius = SCROLL_MONTH_RADIUS): string[] {
  const center = monthStartIso(centerIso);
  return Array.from({ length: radius * 2 + 1 }, (_, index) => shiftMonthIso(center, index - radius));
}