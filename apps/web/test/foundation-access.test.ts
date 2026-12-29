import { afterEach, describe, expect, it, vi } from 'vitest';
import { foundationPath, invalidateFoundationAccessCache, readFoundationAccess, resolvePostAuthPath } from '../lib/foundation-access';
import { lifeSliceEnabled } from '../lib/life/life-slice-gate';

vi.mock('../lib/life/life-slice-gate', () => ({
  lifeSliceEnabled: vi.fn(),
}));

vi.mock('@/lib/auth/auth-storage', () => ({
  getAccessToken: vi.fn(() => 'token'),
  setAccessToken: vi.fn(),
  clearAccessToken: vi.fn(),
}));

describe('foundation access', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.mocked(lifeSliceEnabled).mockReset();
    invalidateFoundationAccessCache();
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

  it('sends a member without foundation to /fundacion', async () => {
    vi.mocked(lifeSliceEnabled).mockReturnValue(true);
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ allowed: false, reason: 'foundation', confirmed: false }), { status: 403 }),
      ),
    );
    await expect(
      resolvePostAuthPath(
        {
          role: 'USER',
          onboardingStep: 'WELCOME',
          access: { canUseMemberProduct: true, isMemberPreview: false },
          id: 'user-1',
          welcome: { version: 'bienvenida@1', status: 'unseen', scene: 1, intent: null, updatedAt: null },
        },
        null,
        'token',
      ),
    ).resolves.toBe('/fundacion?next=%2Fpanel');
  });

  it('does not reopen cinematic welcome after foundation is confirmed', async () => {
    vi.mocked(lifeSliceEnabled).mockReturnValue(true);
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ allowed: true, reason: 'confirmed', confirmed: true }), { status: 200 }),
      ),
    );
    await expect(
      resolvePostAuthPath(
        {
          role: 'USER',
          onboardingStep: 'WELCOME',
          access: { canUseMemberProduct: true, isMemberPreview: false },
          id: 'user-1',
          welcome: { version: 'bienvenida@1', status: 'unseen', scene: 1, intent: null, updatedAt: null },
        },
        null,
        'token',
      ),
    ).resolves.toBe('/panel');
  });

  it('does not reopen the retired welcome route after foundation is confirmed', async () => {
    vi.mocked(lifeSliceEnabled).mockReturnValue(true);
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ allowed: true, reason: 'confirmed', confirmed: true }), { status: 200 }),
      ),
    );
    await expect(
      resolvePostAuthPath(
        {
          role: 'USER',
          onboardingStep: 'WELCOME',
          access: { canUseMemberProduct: true, isMemberPreview: false },
          id: 'user-1',
          welcome: { version: 'bienvenida@1', status: 'skipped', scene: 1, intent: null, updatedAt: null },
        },
        '/bienvenida?repaso=1',
        'token',
      ),
    ).resolves.toBe('/panel');
  });

  it('login after skipped welcome goes to Inicio even if the slice looks off', async () => {
    vi.mocked(lifeSliceEnabled).mockReturnValue(false);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
    await expect(
      resolvePostAuthPath(
        {
          role: 'USER',
          onboardingStep: 'WELCOME',
          access: { canUseMemberProduct: true, isMemberPreview: false },
          id: 'user-1',
          welcome: { version: 'bienvenida@1', status: 'skipped', scene: 1, intent: null, updatedAt: null },
        },
        null,
        'token',
      ),
    ).resolves.toBe('/panel');
  });

  it('refreshes an expired access token before treating the person as logged out', async () => {
    vi.mocked(lifeSliceEnabled).mockReturnValue(true);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('expired', { status: 401 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ accessToken: 'fresh' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ allowed: false, reason: 'foundation', confirmed: false }), { status: 403 }),
      );
    vi.stubGlobal('fetch', fetchMock);
    await expect(readFoundationAccess('stale')).resolves.toEqual({
      status: 'blocked',
      allowed: false,
      confirmed: false,
    });
  });
});
