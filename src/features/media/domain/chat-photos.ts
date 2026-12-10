// Rules of the photos of the order chat (pure). They are private, so they have keys of their own: nothing
// that accepts the key of an item image (./images.ts) accepts one of these.

/** Formats accepted, recognised by the first bytes of the file (sniffImageFormat). No GIF, no HEIC. */
export const CHAT_PHOTO_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp']

/** Largest file accepted: 12 MB, a phone's photo or a screenshot of a 4K screen. */
export const CHAT_PHOTO_MAX_BYTES = 12 * 1024 * 1024

/** Largest picture accepted, in pixels: a phone's 50 megapixel mode. */
export const CHAT_PHOTO_MAX_PIXELS = 50_000_000

/**
 * How many pixels each stored size may have; nothing is enlarged. It counts pixels, not the longest side,
 * so the text of a very tall screenshot stays readable. `full` is what opens large, `thumb` what the
 * conversation shows.
 */
export const CHAT_PHOTO_SIZES = { full: 6_500_000, thumb: 400_000 } as const

export type ChatPhotoSize = keyof typeof CHAT_PHOTO_SIZES

/** WebP cannot have a side longer than 16,383 pixels. */
const LONGEST_SIDE = 12_000

/** The longest side a picture of this size gets when it is stored as `size`. */
export function longestSide(width: number, height: number, size: ChatPhotoSize): number {
  const longest = Math.max(width, height)
  const scale = Math.min(1, Math.sqrt(CHAT_PHOTO_SIZES[size] / (width * height)))
  return Math.min(LONGEST_SIDE, Math.max(1, Math.floor(longest * scale)))
}

/** Object path of one size of a photo in the bucket. */
export function chatPhotoObjectKey(key: string, size: ChatPhotoSize): string {
  return `${key}/${size}.webp`
}

/** A fresh, unguessable key for a new photo (`chat/<uuid>`). */
export function newChatPhotoKey(): string {
  return `chat/${crypto.randomUUID()}`
}
