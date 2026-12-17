import { fetchAuthed } from '@/lib/api';

export type LifeHttp = {
  status: number;
  body: Record<string, unknown>;
  unknown: boolean;
};

async function read(response: Response): Promise<Record<string, unknown>> {
  const body = await response.json().catch(() => ({}));
  return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
}

const flights = new Map<string, Promise<LifeHttp>>();

/** Share one in-flight read so a remount does not open a second transaction. */
export function getLifeShared(token: string, path: string): Promise<LifeHttp> {
  const key = `${path}`;
  const current = flights.get(key);
  if (current) return current;
  const flight = getLife(token, path).finally(() => {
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
    return { status: response.status, body: await read(response), unknown: false };
  } catch {
    return { status: 0, body: {}, unknown: true };
  }
}
