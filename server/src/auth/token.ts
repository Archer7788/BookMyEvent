import { errors, jwtVerify, SignJWT } from 'jose';

const algorithm = 'HS256';
const tokenType = 'JWT';
const issuer = 'book-my-event';
const audience = 'book-my-event';
const lifetimeSeconds = 60 * 60;

function encodeSigningKey(secret: string): Uint8Array {
  const key = new TextEncoder().encode(secret);
  if (key.byteLength < 32) {
    throw new Error('JWT_SECRET must be at least 32 bytes.');
  }
  return key;
}

export function createAccessTokenSigner(secret: string): (userId: string) => Promise<string> {
  const key = encodeSigningKey(secret);

  return (userId) => {
    const issuedAt = Math.floor(Date.now() / 1000);
    return new SignJWT({})
      .setProtectedHeader({ alg: algorithm, typ: tokenType })
      .setIssuer(issuer)
      .setAudience(audience)
      .setSubject(userId)
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + lifetimeSeconds)
      .sign(key);
  };
}

export function createAccessTokenVerifier(secret: string): (token: string) => Promise<string | null> {
  const key = encodeSigningKey(secret);

  return async (token) => {
    try {
      const { payload } = await jwtVerify(token, key, {
        algorithms: [algorithm],
        typ: tokenType,
        issuer,
        audience,
        requiredClaims: ['sub', 'exp'],
        maxTokenAge: lifetimeSeconds,
      });
      return typeof payload.sub === 'string' && payload.sub.length > 0 ? payload.sub : null;
    } catch (error) {
      if (error instanceof errors.JOSEError) return null;
      throw error;
    }
  };
}
