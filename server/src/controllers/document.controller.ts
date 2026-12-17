
import type { Request, Response } from "express";

import { prisma } from "../config/database.js";
import {
  uploadPdfToR2,
  downloadPdfFromR2,
} from "../services/r2.service.js";
import { extractPdfText } from "../services/pdf.service.js";
import { createTextChunks } from "../services/chunk.service.js";
import { storeDocumentChunks } from "../services/vector-storage.service.js";
import { searchDocumentChunks } from "../services/vector-search.service.js";
import { askDocument } from "../services/rag.service.js";
import { RateLimitError } from "../services/embedding.service.js";

// Helper: retrieve a document only if it belongs to the user.
async function findUserDocument(documentId: string, userId: string) {
  return prisma.document.findFirst({
    where: {
      id: documentId,
      userId,
    },
  });
}

// Upload PDF
export async function uploadDocument(
  req: Request,
  res: Response
): Promise<void> {
  const userId = req.user?.userId;
  const file = req.file;

  if (!userId) {
    res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
    return;
  }

  if (!file) {
    res.status(400).json({
      success: false,
      message: "Please upload a PDF file.",
    });
    return;
  }

  // Verify actual PDF signature.
  const isPdf = file.buffer.subarray(0, 5).toString() === "%PDF-";

  if (!isPdf) {
    res.status(400).json({
      success: false,
      message: "Invalid PDF file.",
    });
    return;
  }

  // Upload into the authenticated user's R2 folder.
  const uploaded = await uploadPdfToR2({
    buffer: file.buffer,
    originalName: file.originalname,
    contentType: "application/pdf",
    userId,
  });

  // Register the uploaded document in PostgreSQL.
  const document = await prisma.document.create({
    data: {
      userId,
      filename: file.originalname,
      filePath: uploaded.key,
      mimeType: "application/pdf",
      fileSize: BigInt(file.size),
      status: "UPLOADED",
    },
    select: {
      id: true,
      filename: true,
      mimeType: true,
      fileSize: true,
      status: true,
      createdAt: true,
    },
  });

  res.status(201).json({
    success: true,
    message: "PDF uploaded and registered successfully.",
    data: {
      ...document,
      fileSize: document.fileSize?.toString() ?? null,
    },
  });
}

// Extract PDF text
export async function extractDocumentText(
  req: Request,
  res: Response
): Promise<void> {
  const userId = req.user?.userId;
  const { documentId } = req.body as { documentId?: string };

  if (!userId) {
    res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
    return;
  }

  if (!documentId || typeof documentId !== "string") {
    res.status(400).json({
      success: false,
      message: "Document ID is required.",
    });
    return;
  }

  const document = await findUserDocument(documentId, userId);

  if (!document) {
    res.status(404).json({
      success: false,
      message: "Document not found.",
    });
    return;
  }

  const pdfBuffer = await downloadPdfFromR2(document.filePath);
  const extracted = await extractPdfText(pdfBuffer);

  res.status(200).json({
    success: true,
    message: "PDF text extracted successfully.",
    data: {
      documentId: document.id,
      filename: document.filename,
      ...extracted,
    },
  });
}

// Generate text chunks
export async function chunkDocumentText(
  req: Request,
  res: Response
): Promise<void> {
  const userId = req.user?.userId;
  const { documentId } = req.body as { documentId?: string };

  if (!userId) {
    res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
    return;
  }

  if (!documentId || typeof documentId !== "string") {
    res.status(400).json({
      success: false,
      message: "Document ID is required.",
    });
    return;
  }

  const document = await findUserDocument(documentId, userId);

  if (!document) {
    res.status(404).json({
      success: false,
      message: "Document not found.",
    });
    return;
  }

  const pdfBuffer = await downloadPdfFromR2(document.filePath);
  const extracted = await extractPdfText(pdfBuffer);
  const chunks = createTextChunks(extracted.pages);

  res.status(200).json({
    success: true,
    message: "PDF text chunked successfully.",
    data: {
      documentId: document.id,
      filename: document.filename,
      totalPages: extracted.totalPages,
      totalChunks: chunks.length,
      chunks,
    },
  });
}



export async function processDocument(
  req: Request,
  res: Response
): Promise<void> {
  const userId = req.user?.userId;
  const { documentId } = req.body as { documentId?: string };

  if (!userId) {
    res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
    return;
  }

  if (!documentId || typeof documentId !== "string") {
    res.status(400).json({
      success: false,
      message: "Document ID is required.",
    });
    return;
  }

  const document = await prisma.document.findFirst({
    where: {
      id: documentId,
      userId,
    },
  });

  if (!document) {
    res.status(404).json({
      success: false,
      message: "Document not found.",
    });
    return;
  }

  try {
    // Mark document as processing.
    await prisma.document.update({
      where: { id: document.id },
      data: { status: "PROCESSING" },
    });

    // Download PDF from private R2 storage.
    const pdfBuffer = await downloadPdfFromR2(document.filePath);

    // Extract text page by page.
    const extracted = await extractPdfText(pdfBuffer);

    // Create text chunks.
    const chunks = createTextChunks(extracted.pages);

    if (chunks.length === 0) {
      throw new Error("No readable text found in the PDF.");
    }

    // Generate embeddings and store chunks in PostgreSQL.
    const result = await storeDocumentChunks({
      documentId: document.id,
      chunks,
    });

    // Mark document processing as completed.
    await prisma.document.update({
      where: { id: document.id },
      data: { status: "COMPLETED" },
    });

    res.status(200).json({
      success: true,
      message: "PDF processed and embeddings stored successfully.",
      data: {
        documentId: document.id,
        filename: document.filename,
        totalPages: extracted.totalPages,
        totalChunks: result.totalChunks,
        storedChunks: result.storedCount,
        embeddingModel: "gemini-embedding-001",
        embeddingDimensions: 1536,
        status: "COMPLETED",
      },
    });
  } catch (error) {
    console.error("Document processing error:", error);

    // Mark failed processing so it can be retried.
    try {
      await prisma.document.update({
        where: { id: document.id },
        data: { status: "FAILED" },
      });
    } catch (statusError) {
      console.error("Unable to update document status:", statusError);
    }

    if (error instanceof RateLimitError) {
      if (error.retryAfterSeconds) {
        res.setHeader("Retry-After", String(error.retryAfterSeconds));
      }
      res.status(429).json({
        success: false,
        message: error.message,
      });
      return;
    }

    const isNoTextError =
      error instanceof Error &&
      error.message === "No readable text found in the PDF.";

    const errorMessage = isNoTextError
      ? error.message
      : process.env.NODE_ENV !== "production" && error instanceof Error
        ? `Unable to process the PDF: ${error.message}`
        : "Unable to process the PDF. Please try again.";

    res.status(isNoTextError ? 400 : 500).json({
      success: false,
      message: errorMessage,
    });
  }
}



export async function searchDocument(
  req: Request,
  res: Response
): Promise<void> {
  const userId = req.user?.userId;
  const { documentId, query } = req.body as {
    documentId?: string;
    query?: string;
  };

  if (!userId) {
    res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
    return;
  }

  if (
    !documentId ||
    typeof documentId !== "string" ||
    !query ||
    typeof query !== "string" ||
    !query.trim()
  ) {
    res.status(400).json({
      success: false,
      message: "Valid documentId and query are required.",
    });
    return;
  }

  try {
    // Verify that the document belongs to the authenticated user.
    const document = await prisma.document.findFirst({
      where: {
        id: documentId,
        userId,
        status: "COMPLETED",
      },
      select: {
        id: true,
        filename: true,
      },
    });

    if (!document) {
      res.status(404).json({
        success: false,
        message: "Processed document not found.",
      });
      return;
    }

    // Generate query embedding and retrieve relevant chunks.
    const results = await searchDocumentChunks({
      documentId: document.id,
      query: query.trim(),
      limit: 5,
    });

    res.status(200).json({
      success: true,
      message: "Semantic search completed successfully.",
      data: {
        documentId: document.id,
        filename: document.filename,
        query: query.trim(),
        totalResults: results.length,
        results,
      },
    });
  } catch (error) {
    console.error("Document search error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to search the document. Please try again.",
    });
  }
}



export async function askDocumentQuestion(
  req: Request,
  res: Response
): Promise<void> {
  const userId = req.user?.userId;

  const { documentId, question } = req.body as {
    documentId?: string;
    question?: string;
  };

  // Verify authentication.
  if (!userId) {
    res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
    return;
  }

  // Validate request fields.
  if (
    !documentId ||
    typeof documentId !== "string" ||
    !question ||
    typeof question !== "string" ||
    !question.trim()
  ) {
    res.status(400).json({
      success: false,
      message: "Valid documentId and question are required.",
    });
    return;
  }

  if (question.trim().length > 4000) {
    res.status(400).json({
      success: false,
      message: "Question must not exceed 4000 characters.",
    });
    return;
  }

  try {
    // Verify document ownership and processing status.
    const document = await prisma.document.findFirst({
      where: {
        id: documentId,
        userId,
        status: "COMPLETED",
      },
      select: {
        id: true,
        filename: true,
      },
    });

    if (!document) {
      res.status(404).json({
        success: false,
        message: "Processed document not found.",
      });
      return;
    }

    // Retrieve context and generate the AI answer.
    const result = await askDocument({
      documentId: document.id,
      question: question.trim(),
    });

    res.status(200).json({
      success: true,
      message: "Answer generated successfully.",
      data: {
        documentId: document.id,
        filename: document.filename,
        question: question.trim(),
        answer: result.answer,
        sources: result.sources,
      },
    });
  } catch (error) {
    console.error("Document question answering error:", error);

    if (error instanceof RateLimitError) {
      if (error.retryAfterSeconds) {
        res.setHeader("Retry-After", String(error.retryAfterSeconds));
      }
      res.status(429).json({
        success: false,
        message: error.message,
      });
      return;
    }

    const errorMessage =
      process.env.NODE_ENV !== "production" && error instanceof Error
        ? `Unable to generate an answer: ${error.message}`
        : "Unable to generate an answer. Please try again.";

    res.status(500).json({
      success: false,
      message: errorMessage,
    });
  }
}
