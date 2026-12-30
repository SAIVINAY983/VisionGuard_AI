import { hashPassword, signJwt, verifyJwt, verifyPassword } from './auth.utils';

describe('Auth utilities & JWT RBAC', () => {
  it('hashes and verifies passwords using scrypt', () => {
    const hash = hashPassword('StrongPass!2026');
    expect(verifyPassword('StrongPass!2026', hash)).toBe(true);
    expect(verifyPassword('WrongPass', hash)).toBe(false);
  });

  it('signs and verifies HS256 JWT tokens with role claims', () => {
    const secret = 'test-secret-123';
    const token = signJwt(
      { sub: 1, email: 'officer@visionguard.local', name: 'Officer', role: 'SAFETY_OFFICER' },
      secret,
      60,
    );
    const decoded = verifyJwt(token, secret);
    expect(decoded).not.toBeNull();
    expect(decoded?.role).toBe('SAFETY_OFFICER');
    expect(verifyJwt(token, 'wrong-secret')).toBeNull();
  });
});
