
import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";

import {
  uploadPdfToR2,
  verifyR2Object,
} from "../services/r2.service.js";

async function testR2Upload() {
  const filePath = process.argv[2];

  if (!filePath) {
    throw new Error(
      'Provide a PDF path. Example: npx tsx src/scripts/test-r2-upload.ts "D:/91953/OneDrive/Getting started with OneDrive.pdf"'
    );
  }

  const resolvedPath = path.resolve(filePath);
  const buffer = await readFile(resolvedPath);

  // Check the actual PDF signature.
  if (buffer.subarray(0, 5).toString() !== "%PDF-") {
    throw new Error("The selected file is not a valid PDF signature.");
  }

  const originalName = path.basename(resolvedPath);

  console.log("Uploading PDF to Cloudflare R2...");

  const uploaded = await uploadPdfToR2({
    buffer,
    originalName,
    contentType: "application/pdf",
  });

  console.log("Upload successful!");
  console.log({
    bucket: uploaded.bucket,
    key: uploaded.key,
    size: uploaded.size,
    etag: uploaded.etag,
  });

  console.log("Verifying uploaded object...");

  const verification = await verifyR2Object(uploaded.key);

  console.log("R2 object verified!");
  console.log(verification);
}

testR2Upload().catch((error: unknown) => {
  console.error("R2 upload test failed:", error);
  process.exitCode = 1;
});
