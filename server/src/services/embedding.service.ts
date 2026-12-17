import { gemini } from "../config/gemini.js";

const EMBEDDING_MODEL = "gemini-embedding-001";
const EMBEDDING_DIMENSIONS = 1536;
const MAX_RETRY_DELAY_MS = 90_000;

export type EmbeddingTask =
  | "RETRIEVAL_DOCUMENT"
  | "RETRIEVAL_QUERY";

export interface EmbeddingOptions {
  maxRetries?: number;
}

export class RateLimitError extends Error {
  retryAfterSeconds?: number;

  constructor(message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = "RateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRateLimitError(error: unknown): {
  isRateLimit: boolean;
  isHardQuota: boolean;
  retryAfterMs: number;
} {
  const status =
    typeof error === "object" && error !== null && "status" in error
      ? Number((error as { status?: unknown }).status)
      : undefined;

  const message = error instanceof Error ? error.message : String(error ?? "");

  const isRateLimit =
    status === 429 ||
    message.includes('"code":429') ||
    message.includes("RESOURCE_EXHAUSTED");

  if (!isRateLimit) {
    return { isRateLimit: false, isHardQuota: false, retryAfterMs: 0 };
  }

  // Detect exhausted daily quota or zero-limit tier where sleeping won't help.
  const isHardQuota =
    /quotaValue"\s*:\s*"0"/.test(message) ||
    /limit:\s*0\b/i.test(message) ||
    /per_day|per day/i.test(message);

  // Extract Gemini's suggested retry delay (e.g. "retryDelay":"52s" or "retry in 52.8s").
  const delayMatch =
    message.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/) ||
    message.match(/retry in (\d+(?:\.\d+)?)s/i);

  const parsedSeconds = delayMatch ? Number(delayMatch[1]) : NaN;
  const retryAfterMs = Number.isFinite(parsedSeconds)
    ? Math.min(Math.ceil(parsedSeconds * 1000) + 1500, MAX_RETRY_DELAY_MS)
    : 15_000;

  return { isRateLimit: true, isHardQuota, retryAfterMs };
}

export async function generateEmbedding(
  text: string,
  taskType: EmbeddingTask = "RETRIEVAL_DOCUMENT",
  options: EmbeddingOptions = {}
): Promise<number[]> {
  if (!text.trim()) {
    throw new Error("Cannot generate embedding for empty text.");
  }

  const maxRetries = options.maxRetries ?? 1;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await gemini.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: text,
        config: {
          taskType,
          outputDimensionality: EMBEDDING_DIMENSIONS,
        },
      });

      const embedding = response.embeddings?.[0]?.values;

      if (!embedding || embedding.length !== EMBEDDING_DIMENSIONS) {
        throw new Error("Gemini returned an invalid embedding.");
      }

      return embedding;
    } catch (error) {
      const { isRateLimit, isHardQuota, retryAfterMs } =
        parseRateLimitError(error);

      if (!isRateLimit) {
        throw error;
      }

      if (isHardQuota) {
        throw new RateLimitError(
          "Gemini embedding API daily quota has been reached. Please check your Gemini API plan or try again later."
        );
      }

      const retryAfterSeconds = Math.ceil(retryAfterMs / 1000);

      if (attempt >= maxRetries) {
        throw new RateLimitError(
          `Gemini API rate limit reached (free tier is 30,000 tokens/min). Please wait about ${retryAfterSeconds} seconds and click Retry.`,
          retryAfterSeconds
        );
      }

      console.warn(
        `Gemini embedding rate limit hit (attempt ${attempt + 1}/${maxRetries + 1}). Retrying in ${retryAfterSeconds}s...`
      );
      await sleep(retryAfterMs);
    }
  }

  throw new Error("Unable to generate embedding.");
}
