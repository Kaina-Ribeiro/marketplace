import 'server-only'

// The photos of the order chat: checked, re-encoded and stored apart from the item images, for the buyer,
// the seller and the owner only. This file does not know who is asking: features/orders checks the order
// before it calls anything here, and no route but that one serves what readChatPhoto() reads.
import {
  CHAT_PHOTO_MAX_BYTES,
  CHAT_PHOTO_MAX_PIXELS,
  CHAT_PHOTO_SIZES,
  chatPhotoObjectKey,
  longestSide,
  newChatPhotoKey,
  type ChatPhotoSize,
} from '../domain/chat-photos'
import { ImageError, sniffImageFormat } from '../domain/images'
import { inTurn } from './in-turn'
import { deleteObject, getObject, putObject, type StoredObject } from './storage'

/** A stored photo and the pixels of its `full` size. */
export type SavedChatPhoto = { key: string; width: number; height: number }

const SIZES = Object.keys(CHAT_PHOTO_SIZES) as ChatPhotoSize[]

/** The bucket is private; this is for a proxy or a person who opens it anyway. */
const PRIVATE = 'private, no-store'

/** A picture that takes longer than this to open was made to take long. */
const RENDER_SECONDS = 20

/**
 * Both sizes as WebP, without what the file carries besides the picture (EXIF, GPS, colour profiles).
 * The quality and `smartSubsample` are for small text, which is what a screenshot is about.
 */
async function render(sharp: typeof import('sharp').default, file: Buffer) {
  const options = { limitInputPixels: CHAT_PHOTO_MAX_PIXELS, failOn: 'error' } as const
  const { width, height } = await sharp(file, options).metadata()
  const resized = (input: Buffer, size: ChatPhotoSize) => {
    const longest = longestSide(width, height, size)
    return (
      sharp(input, options)
        .timeout({ seconds: RENDER_SECONDS })
        // Apply the camera's orientation before EXIF is dropped, so photos are not sideways.
        .rotate()
        .resize({ width: longest, height: longest, fit: 'inside', withoutEnlargement: true })
        // What is transparent in a screenshot would take the colour of the page, and its text with it.
        .flatten({ background: '#ffffff' })
    )
  }
  const full = await resized(file, 'full')
    .webp({ quality: 90, smartSubsample: true })
    .toBuffer({ resolveWithObject: true })
  const thumb = await resized(full.data, 'thumb')
    .webp({ quality: 80, smartSubsample: true })
    .toBuffer()
  return { full: full.data, thumb, width: full.info.width, height: full.info.height }
}

/**
 * Stores a photo and returns its key. Accepts JPEG, PNG and WebP, recognised by their bytes; throws
 * `ImageError` for anything else, too large or broken. When it throws, nothing stays in the storage.
 */
export async function saveChatPhoto(file: Buffer): Promise<SavedChatPhoto> {
  if (file.byteLength > CHAT_PHOTO_MAX_BYTES) {
    throw new ImageError('too_large', `Photo is larger than ${CHAT_PHOTO_MAX_BYTES} bytes`)
  }
  const format = sniffImageFormat(file)
  if (!format || format === 'gif') {
    throw new ImageError('unsupported_type', 'Only JPEG, PNG and WebP photos are accepted')
  }
  // Loaded only when a photo is sent, and apart: when it does not load, the photo is not to blame.
  const { default: sharp } = await import('sharp')
  const photo = await inTurn(() => render(sharp, file)).catch((error: Error) => {
    throw new ImageError('invalid_image', `Photo could not be read: ${error.message}`)
  })
  const key = newChatPhotoKey()
  const stored = await Promise.allSettled(
    SIZES.map((size) =>
      putObject(chatPhotoObjectKey(key, size), photo[size], 'image/webp', PRIVATE),
    ),
  )
  const failed = stored.find((result) => result.status === 'rejected')
  if (failed) {
    await deleteChatPhoto(key).catch(() => {})
    throw failed.reason
  }
  return { key, width: photo.width, height: photo.height }
}

/** One size of a photo, as WebP, or null when the storage does not have it. */
export function readChatPhoto(key: string, size: ChatPhotoSize): Promise<StoredObject | null> {
  return getObject(chatPhotoObjectKey(key, size))
}

/** Only for a photo that no message has: the ones of the messages stay. */
export async function deleteChatPhoto(key: string): Promise<void> {
  await Promise.all(SIZES.map((size) => deleteObject(chatPhotoObjectKey(key, size))))
}
