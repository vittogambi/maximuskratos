/**
 * Sandbox billing dates. A month is the calendar month, clamped to the last
 * civil day. 31 January plus one month is 28 February, or 29 in a leap year.
 * Confirmed provider dates replace this rule when a real adapter exists.
 */
export function addCalendarMonths(from: Date, months: number): Date {
  const year = from.getUTCFullYear();
  const month = from.getUTCMonth();
  const day = from.getUTCDate();
  const firstOfTarget = new Date(Date.UTC(year, month + months, 1));
  const lastDay = new Date(Date.UTC(firstOfTarget.getUTCFullYear(), firstOfTarget.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(
    firstOfTarget.getUTCFullYear(),
    firstOfTarget.getUTCMonth(),
    Math.min(day, lastDay),
    from.getUTCHours(),
    from.getUTCMinutes(),
    from.getUTCSeconds(),
    from.getUTCMilliseconds(),
  ));
}

export function providerEventIsNewer(current: Date | null, incoming: Date | null): boolean {
  if (!incoming) return false;
  if (!current) return true;
  return incoming.getTime() >= current.getTime();
}
