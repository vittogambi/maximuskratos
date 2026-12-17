import type { PrototypeState } from '@/lib/life/model';
import { fingerprintActivities } from '@/lib/life/schedule-contract';
import {
  foundationUserMessage,
  type FoundationSaveKind,
} from '@/features/foundation/foundation-client';
import type { DraftPayload } from '@/lib/life/draft-map';

export type PersistDetails = {
  activityId?: string;
  path?: string;
  field?: string;
  value?: unknown;
};

export type FlushOk = {
  ok: true;
  revision: number;
  planningHash: string | null;
  seq: number;
};

export type FlushFail = {
  ok: false;
  kind: FoundationSaveKind;
  status: number;
  message: string;
  details: PersistDetails | null;
  seq: number;
  remotePayload?: unknown;
  remoteRevision?: number;
};

export type FlushResult = FlushOk | FlushFail;

export type PersistTransport = (input: {
  expectedRevision: number;
  payload: DraftPayload;
}) => Promise<{ status: number; body: Record<string, unknown> }>;

function detailsOf(body: Record<string, unknown>): PersistDetails | null {
  const raw = body.details;
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  return {
    activityId: typeof row.activityId === 'string' ? row.activityId : undefined,
    path: typeof row.path === 'string' ? row.path : undefined,
    field: typeof row.field === 'string' ? row.field : undefined,
    value: row.value,
  };
}

export class FoundationDraftSaver {
  revision = 0;
  planningHash: string | null = null;
  seq = 0;
  pending: { seq: number; state: PrototypeState } | null = null;
  inFlightSeq: number | null = null;
  error: FlushFail | null = null;
  savedFingerprint: string | null = null;
  sessionLocked = false;
  private chain: Promise<FlushResult> = Promise.resolve({
    ok: true,
    revision: 0,
    planningHash: null,
    seq: 0,
  });

  constructor(
    private readonly transport: PersistTransport,
    private readonly toPayload: (state: PrototypeState, hash: string | null) => DraftPayload,
  ) {}

  get hasUnsaved(): boolean {
    return this.pending !== null || this.inFlightSeq !== null;
  }

  fingerprint(state: PrototypeState): string {
    return fingerprintActivities(state.activities, state.overloadAccepted);
  }

  hydrate(revision: number, planningHash: string | null, state: PrototypeState) {
    this.revision = revision;
    this.planningHash = planningHash;
    this.savedFingerprint = this.fingerprint(state);
    this.pending = null;
    this.error = null;
  }

  adoptRevision(revision: number) {
    this.revision = revision;
    this.pending = null;
    this.error = null;
  }

  enqueue(state: PrototypeState): number {
    this.seq += 1;
    this.pending = { seq: this.seq, state };
    if (this.error && this.error.seq !== this.seq) this.error = null;
    return this.seq;
  }

  matchesSaved(state: PrototypeState): boolean {
    return this.savedFingerprint === this.fingerprint(state);
  }

  canConfirm(state: PrototypeState): boolean {
    return (
      !this.sessionLocked &&
      this.pending === null &&
      this.inFlightSeq === null &&
      this.error === null &&
      this.matchesSaved(state)
    );
  }

  flush(): Promise<FlushResult> {
    this.chain = this.chain.then(() => this.drain(), () => this.drain());
    return this.chain;
  }

  enqueueAndFlush(state: PrototypeState): Promise<FlushResult> {
    this.enqueue(state);
    return this.flush();
  }

  private async drain(): Promise<FlushResult> {
    if (!this.pending && this.error?.kind === 'conflict') return this.error;
    let last: FlushResult = {
      ok: true,
      revision: this.revision,
      planningHash: this.planningHash,
      seq: this.seq,
    };
    while (this.pending) {
      if (this.sessionLocked) {
        last = {
          ok: false,
          kind: 'session',
          status: 401,
          message: 'Tu sesión ha expirado. Inicia sesión nuevamente para seguir guardando tu semana.',
          details: null,
          seq: this.pending.seq,
        };
        this.error = last;
        return last;
      }
      const job = this.pending;
      this.pending = null;
      this.inFlightSeq = job.seq;
      const payload = this.toPayload(job.state, this.planningHash);
      const result = await this.transport({ expectedRevision: this.revision, payload });
      this.inFlightSeq = null;
      const stale = job.seq !== this.seq;
      if (result.status === 200) {
        this.revision = Number(result.body.revision ?? this.revision);
        this.planningHash = (result.body.planningHash as string | null) ?? null;
        if (!stale) {
          this.savedFingerprint = this.fingerprint(job.state);
          this.error = null;
        }
        last = { ok: true, revision: this.revision, planningHash: this.planningHash, seq: job.seq };
        continue;
      }
      if (result.status === 401) {
        this.sessionLocked = true;
        this.pending = this.pending ?? job;
        last = {
          ok: false,
          kind: 'session',
          status: 401,
          message: foundationUserMessage(401, String(result.body.message ?? '')).text,
          details: detailsOf(result.body),
          seq: job.seq,
        };
        this.error = last;
        return last;
      }
      if (result.status === 409) {
        last = {
          ok: false,
          kind: 'conflict',
          status: 409,
          message: 'El borrador cambió en otra sesión. Revisa las diferencias antes de continuar.',
          details: detailsOf(result.body),
          seq: job.seq,
          remotePayload: result.body.payload,
          remoteRevision: Number(result.body.revision ?? this.revision),
        };
        this.pending = null;
        this.error = last;
        return last;
      }
      const message = foundationUserMessage(result.status, String(result.body.message ?? ''));
      last = {
        ok: false,
        kind: message.kind,
        status: result.status,
        message: message.text,
        details: detailsOf(result.body),
        seq: job.seq,
      };
      if (stale) {
        continue;
      }
      if (result.status >= 500 || result.status === 0) {
        this.pending = job;
      }
      this.error = last;
      return last;
    }
    return last;
  }
}
