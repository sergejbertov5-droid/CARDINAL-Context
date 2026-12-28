import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

/**
 * AES-256-GCM encryption for API keys at rest.
 * Output format: base64( iv | tag | ciphertext ).
 * The master key is derived from ENCRYPTION_SECRET (32 bytes).
 */

function key(): Buffer {
  const secret = process.env.ENCRYPTION_SECRET ?? process.env.BETTER_AUTH_SECRET ?? "";
  if (!secret) {
    throw new Error(
      "ENCRYPTION_SECRET is not set. Generate one with: openssl rand -base64 32",
    );
  }
  // Derive a stable 32-byte key from the configured secret.
  return createHash("sha256").update(secret).digest();
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64");
}

export function decrypt(payload: string): string {
  const raw = Buffer.from(payload, "base64");
  if (raw.length < 12 + 16) throw new Error("Payload too short");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const enc = raw.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key(), iv, { authTagLength: 16 });
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
}

export function fingerprint(secret: string): string {
  return createHash("sha256").update(secret).digest("hex").slice(0, 12);
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
