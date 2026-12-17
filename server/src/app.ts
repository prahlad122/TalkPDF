
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import multer from "multer";
import cookieParser from "cookie-parser";
import documentRoutes from "./routes/document.routes.js";
import authRoutes from "./routes/auth.routes.js";

const app = express();

// Security middleware
app.use(helmet());

// CORS configuration
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  })
);

/// Request parsing
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
// HTTP request logging
app.use(morgan("dev"));

// Health check
app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "PDF AI Chatbot API is running",
    timestamp: new Date().toISOString(),
  });
});

// Authentication routes
app.use("/api/auth", authRoutes);

// Document routes
app.use("/api/documents", documentRoutes);

// Development-only document routes
if (process.env.NODE_ENV === "development") {
  app.use("/api/dev/documents", documentRoutes);
}

// Global error handler — keep this after all routes
app.use(
  (
    error: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    if (error instanceof multer.MulterError) {
      const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;

      res.status(status).json({
        success: false,
        message:
          error.code === "LIMIT_FILE_SIZE"
            ? "PDF must not exceed 10 MB."
            : error.message,
      });
      return;
    }

    console.error(error);

    res.status(500).json({
      success: false,
      message: "Something went wrong.",
    });
  }
);

export default app;
