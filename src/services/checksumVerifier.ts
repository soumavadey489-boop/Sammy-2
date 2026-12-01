import type {ChecksumVerificationResult, FirmwarePackage} from '../types/nokia';

function bufferToHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Computes a genuine SHA-256 hex digest using the standard Web Crypto API
 * (available natively in modern browsers and Node.js 20+ test runtimes).
 */
export async function computeSha256Hex(input: Uint8Array | ArrayBuffer | string): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto API (crypto.subtle) is unavailable in this context.');
  }

  let data: BufferSource;
  if (typeof input === 'string') {
    data = new TextEncoder().encode(input);
  } else if (input instanceof Uint8Array) {
    // Copy to a clean ArrayBuffer slice to avoid SharedArrayBuffer typing issues
    const copy = new Uint8Array(input.byteLength);
    copy.set(input);
    data = copy;
  } else {
    data = input;
  }

  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return bufferToHex(digest);
}

export function normalizeSha256(hash: string): string {
  return hash.trim().toLowerCase().replace(/^sha256:/, '');
}

export function isValidSha256Hex(hash: string): boolean {
  return /^[a-f0-9]{64}$/.test(normalizeSha256(hash));
}

export async function verifyFirmwarePackage(
  pkg: FirmwarePackage,
  options?: {
    overrideBytes?: Uint8Array;
    simulateCorruption?: boolean;
  }
): Promise<ChecksumVerificationResult> {
  const verifiedAt = new Date().toISOString();
  const expected = normalizeSha256(pkg.expectedSha256);

  if (!isValidSha256Hex(expected)) {
    return {
      verified: false,
      expectedSha256: expected,
      computedSha256: '',
      fileName: pkg.fileName,
      byteSize: pkg.byteSize,
      verifiedAt,
      errorMessage: 'Expected firmware SHA-256 digest is missing or malformed (must be 64 hex characters).',
    };
  }

  const sourceBytes =
    options?.overrideBytes ??
    new TextEncoder().encode(
      options?.simulateCorruption && pkg.tamperedPayload
        ? pkg.tamperedPayload
        : options?.simulateCorruption
          ? `${pkg.simulatedPayload}::CORRUPTED_SECTOR`
          : pkg.simulatedPayload
    );

  const computed = await computeSha256Hex(sourceBytes);
  const verified = computed === expected;

  return {
    verified,
    expectedSha256: expected,
    computedSha256: computed,
    fileName: pkg.fileName,
    byteSize: options?.overrideBytes ? options.overrideBytes.byteLength : pkg.byteSize,
    verifiedAt,
    errorMessage: verified
      ? undefined
      : 'SHA-256 checksum mismatch. The firmware file appears corrupted, truncated, or modified — reflashing is blocked for device safety.',
  };
}

export async function verifyUploadedFirmwareFile(
  file: File,
  expectedSha256: string
): Promise<ChecksumVerificationResult> {
  const verifiedAt = new Date().toISOString();
  const normalizedExpected = normalizeSha256(expectedSha256);

  if (!isValidSha256Hex(normalizedExpected)) {
    return {
      verified: false,
      expectedSha256: normalizedExpected,
      computedSha256: '',
      fileName: file.name,
      byteSize: file.size,
      verifiedAt,
      errorMessage: 'Please enter a valid 64-character SHA-256 hash before verifying the uploaded firmware image.',
    };
  }

  const buffer = await file.arrayBuffer();
  const computed = await computeSha256Hex(buffer);
  const verified = computed === normalizedExpected;

  return {
    verified,
    expectedSha256: normalizedExpected,
    computedSha256: computed,
    fileName: file.name,
    byteSize: file.size,
    verifiedAt,
    errorMessage: verified
      ? undefined
      : 'Uploaded firmware image does not match the expected SHA-256 digest. Reflashing is blocked.',
  };
}
