import type { Request, Response, NextFunction } from "express";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function normalizeOrigin(value: string): string {
  return value.trim().replace(/\/+$/, "");
}

function getOriginFromHeader(value?: string): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

export function getAllowedOrigins(): string[] {
  const raw = process.env.CLIENT_URL || "http://localhost:3000";
  return raw
    .split(",")
    .map(normalizeOrigin)
    .filter(Boolean);
}

export function csrfProtection(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }

  // Requests authenticated via Bearer token are not vulnerable to cookie CSRF.
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    next();
    return;
  }

  const allowedOrigins = new Set(getAllowedOrigins());

  // Also allow requests whose Origin matches the backend's own host.
  const host = req.headers.host;
  const proto = req.protocol;
  if (host && proto) {
    allowedOrigins.add(`${proto}://${host}`);
  }

  const requestOrigin =
    getOriginFromHeader(req.headers.origin) ??
    getOriginFromHeader(req.headers.referer);

  if (requestOrigin && !allowedOrigins.has(normalizeOrigin(requestOrigin))) {
    res.status(403).json({
      success: false,
      message: "Cross-site request forbidden.",
    });
    return;
  }

  // Require a custom header on cookie-authenticated state-changing requests
  // to block plain cross-site HTML forms (including multipart/form-data).
  if (req.cookies?.talkpdf_token) {
    if (req.headers["x-requested-with"] !== "TalkPDF") {
      res.status(403).json({
        success: false,
        message: "Missing required CSRF protection header.",
      });
      return;
    }
  }

  next();
}
