
export interface PageInput {
  pageNumber: number;
  text: string;
}

export interface TextChunk {
  chunkIndex: number;
  pageNumber: number;
  content: string;
}

const CHUNK_SIZE = 4000;
const CHUNK_OVERLAP = 600;

export function createTextChunks(pages: PageInput[]): TextChunk[] {
  const chunks: TextChunk[] = [];
  let chunkIndex = 0;

  for (const page of pages) {
    const text = page.text.trim();

    if (!text) continue;

    let start = 0;

    while (start < text.length) {
      let end = Math.min(start + CHUNK_SIZE, text.length);

      // Prefer breaking at a paragraph or word boundary.
      if (end < text.length) {
        const newline = text.lastIndexOf("\n", end);
        const space = text.lastIndexOf(" ", end);
        const boundary = Math.max(newline, space);

        if (boundary > start + CHUNK_SIZE * 0.6) {
          end = boundary;
        }
      }

      const content = text.slice(start, end).trim();

      if (content) {
        chunks.push({
          chunkIndex: chunkIndex++,
          pageNumber: page.pageNumber,
          content,
        });
      }

      if (end >= text.length) break;

      start = Math.max(end - CHUNK_OVERLAP, start + 1);
    }
  }

  return chunks;
}
