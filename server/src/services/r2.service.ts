
import {
  PutObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import {
  r2,
  R2_BUCKET_NAME,
} from "../config/r2.js";
import { GetObjectCommand } from "@aws-sdk/client-s3";
interface UploadPdfInput {
  buffer: Buffer;
  originalName: string;
  contentType: string;
  userId?: string;
}

export async function uploadPdfToR2(input: UploadPdfInput) {
  const safeName = input.originalName
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(-150);

  const folder = input.userId
    ? `documents/${input.userId}`
    : "documents/test";

  const key = `${folder}/${randomUUID()}-${safeName}`;

  const result = await r2.send(
    new PutObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: key,
      Body: input.buffer,
      ContentType: input.contentType,
      ContentLength: input.buffer.length,
    })
  );

  return {
    bucket: R2_BUCKET_NAME,
    key,
    etag: result.ETag,
    size: input.buffer.length,
  };
}

export async function verifyR2Object(key: string) {
  const result = await r2.send(
    new HeadObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: key,
    })
  );

  return {
    exists: true,
    contentLength: result.ContentLength,
    contentType: result.ContentType,
    etag: result.ETag,
  };
}


export async function downloadPdfFromR2(key: string): Promise<Buffer> {
  const result = await r2.send(
    new GetObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: key,
    })
  );

  if (!result.Body) {
    throw new Error("PDF object not found in R2");
  }

  const bytes = await result.Body.transformToByteArray();

  return Buffer.from(bytes);
}
