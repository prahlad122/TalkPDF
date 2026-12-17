
import { prisma } from "../config/database.js";
import { generateEmbedding } from "./embedding.service.js";

interface SearchInput {
  documentId: string;
  query: string;
  limit?: number;
}

export async function searchDocumentChunks({
  documentId,
  query,
  limit = 5,
}: SearchInput) {
  const embedding = await generateEmbedding(
    query,
    "RETRIEVAL_QUERY"
  );

  const vector = `[${embedding.join(",")}]`;

  const results = await prisma.$queryRaw<
    {
      id: string;
      chunkIndex: number;
      pageNumber: number | null;
      content: string;
      similarity: number;
    }[]
  >`
    SELECT
      "id",
      "chunkIndex",
      "pageNumber",
      "content",
      1 - ("embedding" <=> ${vector}::vector) AS similarity
    FROM "DocumentChunk"
    WHERE "documentId" = ${documentId}::uuid
      AND "embedding" IS NOT NULL
    ORDER BY "embedding" <=> ${vector}::vector
    LIMIT ${limit}
  `;

  return results;
}
