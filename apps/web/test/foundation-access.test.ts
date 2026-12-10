import { afterEach, describe, expect, it, vi } from 'vitest';
import { foundationPath, readFoundationAccess } from '../lib/foundation-access';
import { lifeSliceEnabled } from '../lib/life-slice-gate';

vi.mock('../lib/life-slice-gate', () => ({
  lifeSliceEnabled: vi.fn(),
}));

describe('foundation access', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.mocked(lifeSliceEnabled).mockReset();
  });

  it('builds the fundacion path', () => {
    expect(foundationPath('/semana')).toBe('/fundacion?next=%2Fsemana');
    expect(foundationPath('/fundacion')).toBe('/fundacion');
  });

  it('treats a 404 as mismatch when the web slice is on', async () => {
    vi.mocked(lifeSliceEnabled).mockReturnValue(true);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
    await expect(readFoundationAccess('token')).resolves.toEqual({
      status: 'mismatch',
      allowed: false,
      confirmed: false,
    });
  });

  it('treats a 404 as off when the web slice is off', async () => {
    vi.mocked(lifeSliceEnabled).mockReturnValue(false);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
    await expect(readFoundationAccess('token')).resolves.toEqual({
      status: 'off',
      allowed: true,
      confirmed: true,
    });
  });
});
