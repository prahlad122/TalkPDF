
import type { Request, Response } from "express";
import { z } from "zod";

import {
  loginUser,
  registerUser,
} from "../services/auth.service.js";

import { prisma } from "../config/database.js";

// Authentication cookie configuration
const AUTH_COOKIE_NAME = "talkpdf_token";

const authCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  maxAge: 24 * 60 * 60 * 1000,
  path: "/",
} as const;

// Set authentication cookie
function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, authCookieOptions);
}

// Clear authentication cookie
function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    path: "/",
  });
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
    setAuthCookie(res, result.token);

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
    setAuthCookie(res, result.token);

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
  _req: Request,
  res: Response
): Promise<void> {
  clearAuthCookie(res);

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
