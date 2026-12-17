
import { randomUUID } from "node:crypto";
import { prisma } from "../config/database.js";
import { generateEmbedding } from "./embedding.service.js";
import type { TextChunk } from "./chunk.service.js";

interface StoreChunksInput {
  documentId: string;
  chunks: TextChunk[];
}

export async function storeDocumentChunks({
  documentId,
  chunks,
}: StoreChunksInput) {
  // Skip chunks that were already embedded on a previous attempt.
  const existing = await prisma.$queryRaw<{ chunkIndex: number }[]>`
    SELECT "chunkIndex"
    FROM "DocumentChunk"
    WHERE "documentId" = ${documentId}::uuid
      AND "embedding" IS NOT NULL
  `;
  const embeddedIndices = new Set(existing.map((row) => row.chunkIndex));

  let storedCount = embeddedIndices.size;

  for (const chunk of chunks) {
    if (embeddedIndices.has(chunk.chunkIndex)) {
      continue;
    }

    const embedding = await generateEmbedding(
      chunk.content,
      "RETRIEVAL_DOCUMENT",
      { maxRetries: 5 }
    );

    if (embedding.length !== 1536) {
      throw new Error("Invalid embedding dimensions.");
    }

    const vector = `[${embedding.join(",")}]`;
    const chunkId = randomUUID();

    await prisma.$executeRaw`
      INSERT INTO "DocumentChunk" (
        "id",
        "documentId",
        "chunkIndex",
        "pageNumber",
        "content",
        "embedding"
      )
      VALUES (
        ${chunkId}::uuid,
        ${documentId}::uuid,
        ${chunk.chunkIndex},
        ${chunk.pageNumber},
        ${chunk.content},
        ${vector}::vector
      )
      ON CONFLICT ("documentId", "chunkIndex")
      DO UPDATE SET
        "pageNumber" = EXCLUDED."pageNumber",
        "content" = EXCLUDED."content",
        "embedding" = EXCLUDED."embedding"
    `;

    storedCount++;
  }

  return {
    storedCount,
    totalChunks: chunks.length,
  };
}
