import { SignJWT } from 'jose';

export function createAccessTokenSigner(secret: string): (userId: string) => Promise<string> {
  const key = new TextEncoder().encode(secret);
  if (key.byteLength < 32) {
    throw new Error('JWT_SECRET must be at least 32 bytes.');
  }

  return (userId) => {
    const issuedAt = Math.floor(Date.now() / 1000);
    return new SignJWT({})
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setIssuer('book-my-event')
      .setAudience('book-my-event')
      .setSubject(userId)
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + 60 * 60)
      .sign(key);
  };
}
