import { Router } from "express";

import {
  uploadDocument,
  extractDocumentText,
  chunkDocumentText,
  processDocument,
  searchDocument,
  askDocumentQuestion,
} from "../controllers/document.controller.js";

import { uploadPdf } from "../middleware/upload.middleware.js";
import { authenticate } from "../middleware/auth.middleware.js";

const router = Router();

// All document routes require authentication.
router.post("/upload", authenticate, uploadPdf.single("file"), uploadDocument);

router.post("/extract", authenticate, extractDocumentText);

router.post("/chunk", authenticate, chunkDocumentText);
router.post("/process", authenticate, processDocument);
router.post("/search", authenticate, searchDocument);
router.post("/ask", authenticate, askDocumentQuestion);

export default router;
