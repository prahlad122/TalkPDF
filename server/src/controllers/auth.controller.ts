
import type { Request, Response } from "express";
import { z } from "zod";

import {
  loginUser,
  registerUser,
} from "../services/auth.service.js";

import { prisma } from "../config/database.js";

// Authentication cookie configuration
const AUTH_COOKIE_NAME = "talkpdf_token";
const AUTH_COOKIE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

function isSecureRequest(req: Request): boolean {
  if (process.env.NODE_ENV === "production") return true;
  if (req.secure) return true;
  const forwardedProto = req.headers["x-forwarded-proto"];
  if (typeof forwardedProto === "string") {
    return forwardedProto.split(",")[0]?.trim() === "https";
  }
  return false;
}

function getSameSitePolicy(secure: boolean): "lax" | "strict" | "none" {
  const configured = process.env.COOKIE_SAME_SITE?.trim().toLowerCase();
  if (configured === "lax" || configured === "strict") {
    return configured;
  }
  if (configured === "none" && secure) {
    return "none";
  }
  // Default to "lax" for first-party cookies (same-origin proxy & local dev).
  // Set COOKIE_SAME_SITE=none only if serving the API directly cross-site over HTTPS.
  return "lax";
}

function getBaseCookieOptions(req: Request) {
  const secure = isSecureRequest(req);
  const sameSite = getSameSitePolicy(secure);

  return {
    httpOnly: true,
    secure,
    sameSite,
    path: "/",
  } as const;
}

// Set authentication cookie
function setAuthCookie(req: Request, res: Response, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    ...getBaseCookieOptions(req),
    maxAge: AUTH_COOKIE_MAX_AGE_MS,
  });
}

// Clear authentication cookie (must use matching attributes so browsers delete it)
function clearAuthCookie(req: Request, res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, getBaseCookieOptions(req));
}

// Registration validation
const registerSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(320),
  password: z
    .string()
    .min(8, "Password must contain at least 8 characters.")
    .max(72, "Password must not exceed 72 characters."),
});

// Login validation
const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(320),
  password: z
    .string()
    .min(1, "Password is required.")
    .max(72, "Invalid email or password."),
});

// Helper to return validation errors
function getValidationErrors(error: z.ZodError) {
  return error.issues.map((issue) => ({
    field: issue.path.join("."),
    message: issue.message,
  }));
}

// Register controller
export async function register(
  req: Request,
  res: Response
): Promise<void> {
  const validation = registerSchema.safeParse(req.body);

  if (!validation.success) {
    res.status(400).json({
      success: false,
      message: "Validation failed.",
      errors: getValidationErrors(validation.error),
    });
    return;
  }

  try {
    const result = await registerUser(validation.data);

    // Store JWT in an httpOnly cookie
    res.setHeader("Cache-Control", "no-store");
    setAuthCookie(req, res, result.token);
    console.info("[auth:register]", {
      tokenGenerated: Boolean(result.token),
      hasSetCookieHeader: Boolean(res.getHeader("set-cookie")),
    });

    res.status(201).json({
      success: true,
      message: "Account created successfully.",
      data: {
        user: result.user,
      },
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "An account with this email already exists."
    ) {
      res.status(409).json({
        success: false,
        message: error.message,
      });
      return;
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
      return;
    }

    console.error("Registration error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to create account. Please try again later.",
    });
  }
}

// Login controller
export async function login(
  req: Request,
  res: Response
): Promise<void> {
  const validation = loginSchema.safeParse(req.body);

  if (!validation.success) {
    res.status(400).json({
      success: false,
      message: "Validation failed.",
      errors: getValidationErrors(validation.error),
    });
    return;
  }

  try {
    const result = await loginUser(validation.data);

    // Store JWT in an httpOnly cookie
    res.setHeader("Cache-Control", "no-store");
    setAuthCookie(req, res, result.token);
    console.info("[auth:login]", {
      tokenGenerated: Boolean(result.token),
      hasSetCookieHeader: Boolean(res.getHeader("set-cookie")),
    });

    res.status(200).json({
      success: true,
      message: "Login successful.",
      data: {
        user: result.user,
      },
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "Invalid email or password."
    ) {
      res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
      return;
    }

    console.error("Login error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to log in. Please try again later.",
    });
  }
}

// Logout controller
export async function logout(
  req: Request,
  res: Response
): Promise<void> {
  res.setHeader("Cache-Control", "no-store");
  clearAuthCookie(req, res);
  console.info("[auth:logout]", {
    hasSetCookieHeader: Boolean(res.getHeader("set-cookie")),
  });

  res.status(200).json({
    success: true,
    message: "Logged out successfully.",
  });
}

// Get authenticated user
export async function getMe(
  req: Request,
  res: Response
): Promise<void> {
  res.setHeader("Cache-Control", "no-store");

  try {
    const userId = req.user?.userId;

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        createdAt: true,
      },
    });

    if (!user) {
      res.status(404).json({
        success: false,
        message: "User account not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Authenticated user retrieved successfully.",
      data: { user },
    });
  } catch (error) {
    console.error("Get current user error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to retrieve user information.",
    });
  }
}
