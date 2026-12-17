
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

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      await apiRequest<AuthResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      // Confirm the browser stored and sent back the session cookie before navigating.
      try {
        await apiRequest<AuthResponse>("/auth/me");
      } catch {
        setError(
          "Sign-in succeeded, but your browser did not retain the session cookie. Please allow cookies for this site and try again."
        );
        return;
      }

      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to log in."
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
              WELCOME BACK
            </p>
            <h1 className="text-3xl font-bold text-white">
              Sign in to TalkPDF
            </h1>
            <p className="text-sm text-[#91a095] mt-2">
              Continue your conversations with your documents.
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
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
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
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <p className="text-center text-sm text-[#91a095] mt-7">
            Don't have an account?{" "}
            <Link href="/register" className="font-semibold text-[#91e52d] hover:underline">
              Create account
            </Link>
          </p>
        </section>

        <p className="text-center text-xs text-[#647568] mt-6">
          Your documents deserve smarter conversations.
        </p>
      </div>
    </main>
  );
}
