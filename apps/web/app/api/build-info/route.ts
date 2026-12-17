import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NextResponse } from 'next/server';
import { evaluateWebLifeGate } from '@/lib/life/life-slice-gate';

export const dynamic = 'force-dynamic';

function readBuildId(): string {
  try {
    const dist = process.env.NEXT_DIST_DIR || '.next';
    return readFileSync(join(process.cwd(), dist, 'BUILD_ID'), 'utf8').trim();
  } catch {
    return 'dev';
  }
}

export function GET() {
  const gate = evaluateWebLifeGate(process.env);
  return NextResponse.json(
    {
      service: 'maximus-kratos-web',
      commit: process.env.NEXT_PUBLIC_MK_BUILD_COMMIT ?? 'unknown',
      dirty: process.env.NEXT_PUBLIC_MK_BUILD_DIRTY ?? 'unknown',
      builtAt: process.env.NEXT_PUBLIC_MK_BUILD_TIME ?? 'unknown',
      buildId: readBuildId(),
      lifeProfile: gate.profile,
      lifeEnabled: gate.enabled,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
