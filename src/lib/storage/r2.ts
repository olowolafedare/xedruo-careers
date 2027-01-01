import "server-only";

import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const accessKeyId = process.env.R2_ACCESS_KEY_ID;
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
const bucketName = process.env.R2_BUCKET_NAME;
// Profile pictures used to live in their own bucket. Uploads to it failed
// (likely the R2 API token is not scoped to it), so they now share the
// R2_BUCKET_NAME bucket instead.
// const profilePicturesBucketName = "hireuo-profiles";

function getR2Credentials() {
  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error("Cloudflare R2 environment variables are incomplete.");
  }

  return { accountId, accessKeyId, secretAccessKey };
}

function getDefaultBucketName() {
  if (!bucketName) {
    throw new Error("R2_BUCKET_NAME is not configured.");
  }

  return bucketName;
}

let client: S3Client | undefined;

function getClient() {
  const config = getR2Credentials();

  if (!client) {
    client = new S3Client({
      region: "auto",
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  return client;
}

async function uploadFile(bucketName: string, input: {
  key: string;
  body: Buffer;
  contentType: string;
}) {
  await getClient().send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: input.key,
      Body: input.body,
      ContentType: input.contentType,
    }),
  );
}

function buildContentDisposition(fileName: string) {
  const fallback = fileName
    .replace(/[^\x20-\x7E]/g, "_")
    .replace(/["\\]/g, "_");
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

async function createFileUrl(
  bucketName: string,
  key: string,
  options?: { downloadName?: string; expiresIn?: number },
) {
  return getSignedUrl(
    getClient(),
    new GetObjectCommand({
      Bucket: bucketName,
      Key: key,
      ...(options?.downloadName
        ? {
            ResponseContentDisposition: buildContentDisposition(
              options.downloadName,
            ),
          }
        : {}),
    }),
    { expiresIn: options?.expiresIn ?? 300 },
  );
}

async function deleteFile(bucketName: string, key: string) {
  await getClient().send(
    new DeleteObjectCommand({
      Bucket: bucketName,
      Key: key,
    }),
  );
}

async function downloadFile(bucketName: string, key: string) {
  const response = await getClient().send(
    new GetObjectCommand({
      Bucket: bucketName,
      Key: key,
    }),
  );
  if (!response.Body) {
    throw new Error("Stored file had no content.");
  }
  return Buffer.from(await response.Body.transformToByteArray());
}

export async function uploadPrivateFile(input: {
  key: string;
  body: Buffer;
  contentType: string;
}) {
  return uploadFile(getDefaultBucketName(), input);
}

export async function downloadPrivateFile(key: string) {
  return downloadFile(getDefaultBucketName(), key);
}

export async function createPrivateFileUrl(
  key: string,
  options?: { downloadName?: string; expiresIn?: number },
) {
  return createFileUrl(getDefaultBucketName(), key, options);
}

export async function deletePrivateFile(key: string) {
  return deleteFile(getDefaultBucketName(), key);
}

export async function uploadProfilePicture(input: {
  key: string;
  body: Buffer;
  contentType: string;
}) {
  // Profile pictures share the private documents bucket (under the
  // candidate-pictures/ prefix) and are only served through signed URLs.
  return uploadFile(getDefaultBucketName(), input);
}

export async function createProfilePictureUrl(key: string) {
  return createFileUrl(getDefaultBucketName(), key);
}

export async function deleteProfilePicture(key: string) {
  return deleteFile(getDefaultBucketName(), key);
}
