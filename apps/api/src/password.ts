import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

function derive(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  return ['scrypt-v1', salt, (await derive(password, salt)).toString('hex')].join(':');
}

export async function verifyPassword(password: string, encoded?: string) {
  // Missing accounts do the same work as registered accounts.
  const [version, salt, expected] = (encoded ?? '').split(':');
  const derived = await derive(password, salt || '0'.repeat(32));
  return version === 'scrypt-v1' && !!expected && expected.length === 128 &&
    timingSafeEqual(derived, Buffer.from(expected, 'hex'));
}
