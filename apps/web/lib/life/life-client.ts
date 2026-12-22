import { fetchAuthed } from '@/lib/api';
import { invalidateMemberSectionCache } from '@/lib/member-section-cache';

export type LifeHttp = {
  status: number;
  body: Record<string, unknown>;
  unknown: boolean;
  stale?: boolean;
};

async function read(response: Response): Promise<Record<string, unknown>> {
  const body = await response.json().catch(() => ({}));
  return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
}

const flights = new Map<string, Promise<LifeHttp>>();
let sessionGeneration = 0;
let activeAccountId: string | null = null;

/** Current session generation; increments on logout, account change, or foundation confirm. */
export function getLifeSessionGeneration(): number {
  return sessionGeneration;
}

/** Isolate in-flight life reads by account id (never by credential fragments). */
export function setLifeSessionScope(accountId: string | null): void {
  if (activeAccountId !== accountId) {
    activeAccountId = accountId;
    clearLifeFlights();
  }
}

/** Invalidate all in-flight shared reads and advance the session generation. */
export function clearLifeFlights(): void {
  sessionGeneration += 1;
  flights.clear();
}

/** Share one in-flight read per account + session generation + path so remounts do not duplicate reads. */
export function getLifeShared(token: string, path: string, accountScope?: string | null): Promise<LifeHttp> {
  const gen = sessionGeneration;
  const owner = accountScope ?? activeAccountId ?? 'anonymous';
  const key = `${gen}:${owner}:${path}`;
  const current = flights.get(key);
  if (current) return current;
  const flight = getLife(token, path)
    .then((result) => (gen !== sessionGeneration ? { ...result, stale: true } : result))
    .finally(() => {
      if (flights.get(key) === flight) flights.delete(key);
    });
  flights.set(key, flight);
  return flight;
}

export async function getLife(token: string, path: string): Promise<LifeHttp> {
  try {
    const response = await fetchAuthed(token, `/api/v1${path}`, { method: 'GET' });
    return { status: response.status, body: await read(response), unknown: false };
  } catch {
    return { status: 0, body: {}, unknown: true };
  }
}

export async function postLife(token: string, path: string, body: unknown): Promise<LifeHttp> {
  try {
    const response = await fetchAuthed(token, `/api/v1${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const result = { status: response.status, body: await read(response), unknown: false };
    if (result.status > 0 && result.status < 400) invalidateMemberSectionCache();
    return result;
  } catch {
    return { status: 0, body: {}, unknown: true };
  }
}
