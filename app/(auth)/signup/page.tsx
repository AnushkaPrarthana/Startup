"use client";

import { useState } from "react";
import { createClientComponentClient } from "@supabase/auth-helpers-nextjs";
import Link from "next/link";

export default function SignupPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function handleSignUp() {
    setError(null);

    // Validation
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsLoading(true);

    const supabase = createClientComponentClient();
    const { error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });

    if (signUpError) {
      setError(signUpError.message);
      setIsLoading(false);
      return;
    }

    setIsLoading(false);
    const isMock = process.env.NEXT_PUBLIC_SUPABASE_URL?.includes("supabase-mock");
    if (isMock) {
      window.location.href = "/dashboard";
    } else {
      setSuccess(true);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="bg-white rounded-2xl shadow-sm p-8 w-full max-w-md border border-gray-100">
        {/* Header */}
        <div className="text-center mb-8">
          <Link
            href="/"
            className="text-xl font-bold text-gray-900 tracking-tight"
          >
            AetherED
          </Link>

          {success ? (
            <>
              <div className="mt-8">
                {/* Email icon */}
                <div className="w-14 h-14 rounded-full bg-green-50 flex items-center justify-center mx-auto mb-5">
                  <svg
                    className="w-7 h-7 text-green-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    strokeWidth={1.5}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75"
                    />
                  </svg>
                </div>
                <h1 className="text-2xl font-bold text-gray-900">
                  Check your email
                </h1>
                <p className="text-sm text-gray-500 mt-3 leading-relaxed max-w-xs mx-auto">
                  We sent you a confirmation link. Click it to activate your
                  account.
                </p>
                <Link
                  href="/login"
                  className="inline-block mt-6 text-sm text-blue-600 font-medium hover:text-blue-700 transition"
                >
                  ← Back to Sign In
                </Link>
              </div>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-bold text-gray-900 mt-6">
                Start learning for free
              </h1>
              <p className="text-sm text-gray-500 mt-2">
                No credit card required
              </p>
            </>
          )}
        </div>

        {/* Form — hidden when success */}
        {!success && (
          <>
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="signup-email"
                  className="block text-sm font-medium text-gray-700 mb-1.5"
                >
                  Email
                </label>
                <input
                  id="signup-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="your@email.com"
                  disabled={isLoading}
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-300 text-sm text-gray-900
                             placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500
                             focus:border-transparent disabled:opacity-50 transition"
                />
              </div>

              <div>
                <label
                  htmlFor="signup-password"
                  className="block text-sm font-medium text-gray-700 mb-1.5"
                >
                  Password
                </label>
                <input
                  id="signup-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  disabled={isLoading}
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-300 text-sm text-gray-900
                             placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500
                             focus:border-transparent disabled:opacity-50 transition"
                />
                <p className="text-xs text-gray-400 mt-1.5">
                  Minimum 8 characters
                </p>
              </div>

              <div>
                <label
                  htmlFor="signup-confirm-password"
                  className="block text-sm font-medium text-gray-700 mb-1.5"
                >
                  Confirm Password
                </label>
                <input
                  id="signup-confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  disabled={isLoading}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !isLoading) handleSignUp();
                  }}
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-300 text-sm text-gray-900
                             placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500
                             focus:border-transparent disabled:opacity-50 transition"
                />
              </div>

              {/* Error message */}
              {error && (
                <p className="text-sm text-red-600 font-medium">{error}</p>
              )}

              {/* Submit button */}
              <button
                onClick={handleSignUp}
                disabled={isLoading || !email || !password || !confirmPassword}
                className="w-full py-3 bg-blue-600 text-white text-sm font-semibold rounded-xl
                           hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed
                           transition flex items-center justify-center gap-2"
              >
                {isLoading && (
                  <svg
                    className="w-4 h-4 animate-spin"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8v8H4z"
                    />
                  </svg>
                )}
                {isLoading ? "Creating account..." : "Create Account"}
              </button>
            </div>

            {/* Footer link */}
            <p className="text-sm text-gray-500 text-center mt-6">
              Already have an account?{" "}
              <Link
                href="/login"
                className="text-blue-600 font-medium hover:text-blue-700 transition"
              >
                Sign in →
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
