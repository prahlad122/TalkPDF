import { PDFParse } from "pdf-parse";

export interface ExtractedPage {
  pageNumber: number;
  text: string;
}

export interface ExtractedPdf {
  totalPages: number;
  fullText: string;
  pages: ExtractedPage[];
}

export async function extractPdfText(buffer: Buffer): Promise<ExtractedPdf> {
  // Verify PDF signature
  if (buffer.subarray(0, 5).toString() !== "%PDF-") {
    throw new Error("Invalid PDF file");
  }

  const parser = new PDFParse({
    data: new Uint8Array(buffer),
  });

  try {
    const result = await parser.getText();

    const pages: ExtractedPage[] = result.pages.map((page) => ({
      pageNumber: page.num,
      text: page.text.trim(),
    }));

    return {
      totalPages: result.total,
      fullText: result.text,
      pages,
    };
  } finally {
    await parser.destroy();
  }
}
