
import multer from "multer";
import type { Request } from "express";

export const uploadPdf = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1,
  },

  fileFilter: (
    _req: Request,
    file: Express.Multer.File,
    callback
  ) => {
    const validName = file.originalname
      .toLowerCase()
      .endsWith(".pdf");

    const validMime = file.mimetype === "application/pdf";

    if (!validName || !validMime) {
      return callback(
        new Error("Only PDF files are allowed")
      );
    }

    callback(null, true);
  },
});
