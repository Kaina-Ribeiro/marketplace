import 'server-only'

// The S3-compatible storage behind the item images (`images/`, public) and the photos of the order chat
// (`chat/`, private). Only this feature talks to it: the rest of the code calls ./images.ts and
// ./chat-photos.ts. Locally it is the RustFS container of
// docker-compose.yml; on staging and production, whatever S3_* points at.
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  NoSuchKey,
  NotFound,
  PutBucketPolicyCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { env } from '@/lib/env'

/** Keeps one client across dev hot reloads. */
const globalForStorage = globalThis as typeof globalThis & { marketplaceStorage?: S3Client }

/**
 * How long a storage call may take (audit 2026-12-09, O02): 3 s to connect, 10 s without an answer,
 * and one more try. Without them a storage that hangs would hang every image and every photo with it.
 */
export const STORAGE_LIMITS = { connectionTimeout: 3_000, requestTimeout: 10_000, maxAttempts: 2 }

/** An S3 client for `endpoint` with the app's credentials and `limits`. */
export function newStorageClient(
  endpoint = env.storage.endpoint,
  limits = STORAGE_LIMITS,
): S3Client {
  return new S3Client({
    endpoint,
    region: env.storage.region,
    forcePathStyle: env.storage.forcePathStyle,
    credentials: {
      accessKeyId: env.storage.accessKeyId,
      secretAccessKey: env.storage.secretAccessKey,
    },
    maxAttempts: limits.maxAttempts,
    requestHandler: {
      connectionTimeout: limits.connectionTimeout,
      requestTimeout: limits.requestTimeout,
      // Without it the SDK only logs a warning when `requestTimeout` passes, and keeps waiting.
      throwOnRequestTimeout: true,
    },
  })
}

/** The app's S3 client, configured from `env.storage`. */
const client: S3Client = globalForStorage.marketplaceStorage ?? newStorageClient()
globalForStorage.marketplaceStorage = client

/** Writes one object. Objects are never overwritten: every image gets a new key. */
export async function putObject(
  key: string,
  body: Buffer,
  contentType: string,
  cacheControl: string,
): Promise<void> {
  await client.send(
    new PutObjectCommand({
      Bucket: env.storage.bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: cacheControl,
    }),
  )
}

/** Deletes one object; one that is not there is fine. */
export async function deleteObject(key: string): Promise<void> {
  await client.send(new DeleteObjectCommand({ Bucket: env.storage.bucket, Key: key }))
}

/** One stored object, ready to stream to the browser. */
export type StoredObject = {
  body: ReadableStream<Uint8Array>
  contentType: string
  length?: number
}

/** Reads one object, or null when there is none under `key`. */
export async function getObject(key: string): Promise<StoredObject | null> {
  try {
    const result = await client.send(new GetObjectCommand({ Bucket: env.storage.bucket, Key: key }))
    if (!result.Body) return null
    return {
      body: result.Body.transformToWebStream(),
      contentType: result.ContentType ?? 'application/octet-stream',
      length: result.ContentLength,
    }
  } catch (error) {
    if (error instanceof NoSuchKey) return null
    throw error
  }
}

/** `true` when there is an object under `key`. */
export async function objectExists(key: string): Promise<boolean> {
  try {
    await client.send(new HeadObjectCommand({ Bucket: env.storage.bucket, Key: key }))
    return true
  } catch (error) {
    if (error instanceof NotFound) return false
    throw error
  }
}

/**
 * Creates the bucket when missing and lets anyone read (never list or write) the item images, and
 * nothing else: the photos of the order chat are in the same bucket. Since task 1.5 the browser loads
 * images through the site's own route (/imagens/...), so the public read is no longer needed; it stays
 * until S3_PUBLIC_URL is retired. Called by `pnpm db:up`, the integration tests and the demo seed
 * (through ensureImageBucket in ./images.ts), which is how the staging bucket is made.
 */
export async function ensureBucket(): Promise<void> {
  const Bucket = env.storage.bucket
  try {
    await client.send(new HeadBucketCommand({ Bucket }))
  } catch {
    await client.send(new CreateBucketCommand({ Bucket }))
  }
  const publicRead = {
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: { AWS: ['*'] },
        Action: ['s3:GetObject'],
        Resource: [`arn:aws:s3:::${Bucket}/images/*`],
      },
    ],
  }
  await client.send(new PutBucketPolicyCommand({ Bucket, Policy: JSON.stringify(publicRead) }))
}
