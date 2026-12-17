import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function webBriefs(source: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of source.split('\n')) {
    const match = line.match(/^  '(.+)': '(.+)',$/);
    if (match) map.set(match[1], match[2]);
  }
  return map;
}

function apiBriefs(source: string): Map<string, string> {
  const start = source.indexOf('const TEMPLATE_COPY');
  const end = source.indexOf('export function presentTemplate');
  const block = source.slice(start, end);
  const map = new Map<string, string>();
  for (const chunk of block.split(/\n  '[A-Z]+-[A-Z0-9]+': \{/)) {
    const action = chunk.match(/\n    action: '([^']*)',/);
    const shortTitle = chunk.match(/\n    shortActionTitle: '([^']*)',/);
    if (action && shortTitle) map.set(action[1], shortTitle[1]);
  }
  return map;
}

describe('catalog brief titles', () => {
  it('matches the suggested action text to the same short title on the server and the client', () => {
    const root = resolve(__dirname, '../../..');
    const server = apiBriefs(readFileSync(resolve(root, 'apps/api/src/journey/intervention/presentation-copy.ts'), 'utf8'));
    const client = webBriefs(readFileSync(resolve(root, 'apps/web/lib/catalog-presentation.ts'), 'utf8'));
    expect(server.size).toBeGreaterThan(0);
    expect([...client.entries()].sort()).toEqual([...server.entries()].sort());
  });
});
