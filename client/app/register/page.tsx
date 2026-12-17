
"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/lib/api";
import PasswordInput from "@/components/PasswordInput";

interface AuthResponse {
  success: boolean;
  message: string;
  data: {
    user: {
      id: string;
      email: string;
      createdAt: string;
    };
  };
}

export default function RegisterPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      await apiRequest<AuthResponse>("/auth/register", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      // Confirm the browser stored and sent back the session cookie before navigating.
      try {
        await apiRequest<AuthResponse>("/auth/me");
      } catch {
        setError(
          "Account created, but your browser did not retain the session cookie. Please allow cookies for this site and sign in again."
        );
        return;
      }

      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create account."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-5 py-12 bg-[#0b120e]">
      <div className="w-full max-w-md">
        <Link href="/" className="flex justify-center items-center gap-2 mb-9">
          <div className="w-10 h-10 rounded-xl bg-[#91e52d] flex items-center justify-center text-[#0b120e] font-black text-xl">
            T
          </div>
          <span className="text-2xl font-bold text-white">TalkPDF</span>
        </Link>

        <section className="rounded-2xl border border-[#26372b] bg-[#111d16] p-7 sm:p-9 shadow-2xl">
          <div className="mb-7">
            <p className="text-sm font-medium text-[#91e52d] mb-2">
              GET STARTED
            </p>
            <h1 className="text-3xl font-bold text-white">
              Create your account
            </h1>
            <p className="text-sm text-[#91a095] mt-2">
              Start asking questions and exploring your PDFs with AI.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="email" className="block text-sm text-[#edf4ee] mb-2">
                Email address
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#344638] bg-[#0b120e] px-4 py-3 text-white outline-none placeholder:text-[#647568] focus:border-[#91e52d] transition"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm text-[#edf4ee] mb-2">
                Password
              </label>
              <PasswordInput
                id="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
              />
            </div>

            <div>
              <label htmlFor="confirmPassword" className="block text-sm text-[#edf4ee] mb-2">
                Confirm password
              </label>
              <PasswordInput
                id="confirmPassword"
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
              />
            </div>

            {error && (
              <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#91e52d] py-3 font-semibold text-[#0b120e] transition hover:bg-[#a5f044] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? "Creating account..." : "Create account"}
            </button>
          </form>

          <p className="text-center text-sm text-[#91a095] mt-7">
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-[#91e52d] hover:underline">
              Sign in
            </Link>
          </p>
        </section>

        <p className="text-center text-xs text-[#647568] mt-6">
          Securely access your AI-powered document workspace.
        </p>
      </div>
    </main>
  );
}
