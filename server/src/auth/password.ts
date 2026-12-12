import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const hashVersion = 'scrypt-v1';
const saltLength = 16;
const keyLength = 64;
const scryptOptions = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const fallbackSalt = Buffer.alloc(saltLength);
const fallbackKey = Buffer.alloc(keyLength);

function derivePasswordKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, scryptOptions, (error, derivedKey) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(derivedKey);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(saltLength);
  const key = await derivePasswordKey(password, salt);
  return `${hashVersion}$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export async function verifyPassword(password: string, storedHash: string | undefined): Promise<boolean> {
  const parts = storedHash?.split('$') ?? [];
  const [version, encodedSalt = '', encodedKey = ''] = parts;
  const salt = Buffer.from(encodedSalt, 'base64url');
  const key = Buffer.from(encodedKey, 'base64url');
  const hasStoredHash = parts.length === 3 && version === hashVersion
    && salt.length === saltLength && key.length === keyLength;

  // Run the same scrypt work even when the account has no stored hash.
  const derivedKey = await derivePasswordKey(password, hasStoredHash ? salt : fallbackSalt);
  const matches = timingSafeEqual(derivedKey, hasStoredHash ? key : fallbackKey);
  return hasStoredHash && matches;
}
