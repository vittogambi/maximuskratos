/** RFC 5545 text: escape, fold at 75 octets, CRLF. */

const CRLF = '\r\n';

export type IcalEvent = {
  uid: string;
  stampUtc: number;
  startUtc: number;
  endUtc: number;
  summary: string;
};

export function escapeIcalText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\n|\r/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export function formatUtcStamp(utc: number): string {
  const date = new Date(utc);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

export function foldIcalLine(line: string): string {
  const bytes = Buffer.from(line, 'utf8');
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let offset = 0;
  let first = true;
  while (offset < bytes.length) {
    const limit = first ? 75 : 74;
    let end = Math.min(offset + limit, bytes.length);
    while (end > offset && end < bytes.length && (bytes[end] & 0xc0) === 0x80) end -= 1;
    const chunk = bytes.subarray(offset, end).toString('utf8');
    parts.push(first ? chunk : ` ${chunk}`);
    offset = end;
    first = false;
  }
  return parts.join(CRLF);
}

export function renderCalendar(events: IcalEvent[]): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Maximus Kratos//Calendar Export//ES',
    'CALSCALE:GREGORIAN',
  ];
  for (const event of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${event.uid}`,
      `DTSTAMP:${formatUtcStamp(event.stampUtc)}`,
      `DTSTART:${formatUtcStamp(event.startUtc)}`,
      `DTEND:${formatUtcStamp(event.endUtc)}`,
      `SUMMARY:${escapeIcalText(event.summary)}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(foldIcalLine).join(CRLF)}${CRLF}`;
}
