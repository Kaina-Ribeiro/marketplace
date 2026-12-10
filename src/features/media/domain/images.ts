// Image rules shared by the upload code and its callers (pure: no storage, no Next.js). An upload
// is accepted by its first bytes, never by its name or declared type, and every stored image gets
// a key the server generates, so a caller can never choose where a file lands.

/** What the file picker offers; the server decides by the first bytes (sniffImageFormat). */
export const IMAGE_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp']

/**
 * Largest upload accepted, in bytes: 12 MB, like a photo of the order chat, so the store says one limit.
 * Checked before the file is read.
 */
export const IMAGE_MAX_BYTES = 12 * 1024 * 1024

/** Largest picture accepted, in pixels (50 megapixels), so a tiny file cannot expand into GBs. */
export const IMAGE_MAX_PIXELS = 50_000_000

/** Longest side of each stored size, in pixels. Smaller uploads are never enlarged. */
export const IMAGE_SIZES = { full: 1024, thumb: 256 } as const

/** A stored size: `full` for the item page, `thumb` for cards and lists. */
export type ImageSize = keyof typeof IMAGE_SIZES

/**
 * Formats recognised. Only JPEG, PNG and WebP are accepted; a GIF is named to be refused. SVG can carry
 * scripts, so it is not even one of them.
 */
export type ImageFormat = 'jpeg' | 'png' | 'gif' | 'webp'

/** Why an upload was refused; the panel turns it into a message. */
export type ImageErrorReason = 'too_large' | 'unsupported_type' | 'invalid_image'

/** An upload the store refuses (too large, not a supported image, or a broken file). */
export class ImageError extends Error {
  /** What was wrong with the file. */
  readonly reason: ImageErrorReason

  constructor(reason: ImageErrorReason, message: string) {
    super(message)
    this.name = 'ImageError'
    this.reason = reason
  }
}

/** `true` when `file` starts with `signature` at byte `offset`. */
function startsWith(file: Uint8Array, signature: string | number[], offset = 0): boolean {
  const expected =
    typeof signature === 'string' ? [...signature].map((char) => char.charCodeAt(0)) : signature
  if (file.length < offset + expected.length) return false
  return expected.every((byte, index) => file[offset + index] === byte)
}

/**
 * The image format announced by the file's first bytes, or `null` when it is none of these
 * formats (SVG, HTML, PDF, anything else).
 */
export function sniffImageFormat(file: Uint8Array): ImageFormat | null {
  if (startsWith(file, [0xff, 0xd8, 0xff])) return 'jpeg'
  if (startsWith(file, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png'
  if (startsWith(file, 'GIF87a') || startsWith(file, 'GIF89a')) return 'gif'
  if (startsWith(file, 'RIFF') && startsWith(file, 'WEBP', 8)) return 'webp'
  return null
}

const KEY_PATTERN = /^images\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** `true` for a key made by newImageKey(): `images/<lowercase uuid>`, nothing else. */
export function isImageKey(key: string): boolean {
  return KEY_PATTERN.test(key)
}

/** A fresh, unguessable key for a new image (`images/<uuid>`). */
export function newImageKey(): string {
  return `images/${crypto.randomUUID()}`
}

/** Object path of one size of an image in the bucket: `<key>/<size>.webp`. */
export function imageObjectKey(key: string, size: ImageSize): string {
  if (!isImageKey(key)) throw new Error(`Invalid image key: ${JSON.stringify(key)}`)
  return `${key}/${size}.webp`
}
