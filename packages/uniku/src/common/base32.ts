/** The ASCII codes of an alphabet, indexed by digit value. */
export function alphabetCodes(alphabet: string): Uint8Array {
  return Uint8Array.from(alphabet, (char) => char.charCodeAt(0))
}

/**
 * Encode 16 bytes as 26 base32 characters, most significant first.
 *
 * ULID and TypeID share this layout and differ only in letter case. Building the string in one
 * call matters: V8 defers concatenation, then pays for it when the ID is first read.
 */
export function encodeBase32(bytes: Uint8Array, codes: Uint8Array): string {
  return String.fromCharCode(
    codes[bytes[0] >> 5],
    codes[bytes[0] & 0x1f],
    codes[bytes[1] >> 3],
    codes[((bytes[1] << 2) | (bytes[2] >> 6)) & 0x1f],
    codes[(bytes[2] >> 1) & 0x1f],
    codes[((bytes[2] << 4) | (bytes[3] >> 4)) & 0x1f],
    codes[((bytes[3] << 1) | (bytes[4] >> 7)) & 0x1f],
    codes[(bytes[4] >> 2) & 0x1f],
    codes[((bytes[4] << 3) | (bytes[5] >> 5)) & 0x1f],
    codes[bytes[5] & 0x1f],
    codes[bytes[6] >> 3],
    codes[((bytes[6] << 2) | (bytes[7] >> 6)) & 0x1f],
    codes[(bytes[7] >> 1) & 0x1f],
    codes[((bytes[7] << 4) | (bytes[8] >> 4)) & 0x1f],
    codes[((bytes[8] << 1) | (bytes[9] >> 7)) & 0x1f],
    codes[(bytes[9] >> 2) & 0x1f],
    codes[((bytes[9] << 3) | (bytes[10] >> 5)) & 0x1f],
    codes[bytes[10] & 0x1f],
    codes[bytes[11] >> 3],
    codes[((bytes[11] << 2) | (bytes[12] >> 6)) & 0x1f],
    codes[(bytes[12] >> 1) & 0x1f],
    codes[((bytes[12] << 4) | (bytes[13] >> 4)) & 0x1f],
    codes[((bytes[13] << 1) | (bytes[14] >> 7)) & 0x1f],
    codes[(bytes[14] >> 2) & 0x1f],
    codes[((bytes[14] << 3) | (bytes[15] >> 5)) & 0x1f],
    codes[bytes[15] & 0x1f],
  )
}
