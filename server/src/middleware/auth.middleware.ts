
import type { Request, Response, NextFunction } from "express";
import { verifyAccessToken } from "../utils/jwt.js";

// Extend Express Request to include authenticated user information.
declare global {
  namespace Express {
    interface Request {
      user?: {
        userId: string;
      };
    }
  }
}

export function authenticate(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  try {
    // First, check for the authentication cookie.
    const cookieToken = req.cookies?.talkpdf_token;

    // Fallback to Bearer token for Postman/API testing.
    const authHeader = req.headers.authorization;

    const bearerToken =
      authHeader?.startsWith("Bearer ")
        ? authHeader.slice(7)
        : undefined;

    // Prefer cookie authentication.
    const token = cookieToken || bearerToken;

    if (!token) {
      res.status(401).json({
        success: false,
        message: "Authentication token is required.",
      });
      return;
    }

    // Verify JWT and extract user ID.
    const decoded = verifyAccessToken(token);

    // Attach authenticated user to request.
    req.user = {
      userId: decoded.userId,
    };

    next();
  } catch {
    res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token.",
    });
  }
}
