import { createHash, randomFillSync } from 'node:crypto';
import {
  generatePKCEChallenge,
  getCodeChallengeAndMethod,
} from '@supabase/auth-js/dist/main/lib/helpers';

// Use the installed SDK path, before Nuri's browser URL validation runs.
test('Hermes without SubtleCrypto creates a silent S256 request and preserves the verifier for exchange', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  const warn = jest.spyOn(console, 'warn');
  const entries = new Map<string, string>();
  try {
    Object.defineProperty(globalThis, 'crypto', {
      configurable: true,
      value: { getRandomValues: (buffer: Uint32Array) => randomFillSync(buffer) },
    });
    const known = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
    expect(await generatePKCEChallenge(known)).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
    const [challenge, method] = await getCodeChallengeAndMethod({
      getItem: key => entries.get(key) ?? null,
      setItem: (key, value) => { entries.set(key, value); },
      removeItem: key => { entries.delete(key); },
    }, 'test-session');
    const verifier: unknown = JSON.parse(entries.get('test-session-code-verifier') ?? 'null');
    if (typeof verifier !== 'string') throw new Error('missing verifier');
    expect(method).toBe('s256');
    expect(challenge).toBe(createHash('sha256').update(verifier, 'ascii').digest('base64url'));
    expect(challenge).not.toBe(verifier);
    expect(warn).not.toHaveBeenCalled();
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'crypto', descriptor);
    else Reflect.deleteProperty(globalThis, 'crypto');
    warn.mockRestore();
  }
});
