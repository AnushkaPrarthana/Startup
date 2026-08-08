// app/page.tsx
// Server component — AetherED landing page

import { createServerComponentClient } from "@supabase/auth-helpers-nextjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";

export default async function LandingPage() {
  // ── Auth check: redirect logged-in users to dashboard ──
  const cookieStore = await cookies();
  const supabase = createServerComponentClient({ cookies: (() => cookieStore) as any });
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (session) {
    redirect("/dashboard");
  }

  // ── Comparison table data ──
  const comparisons: { others: string; aethered: string }[] = [
    { others: "Watch videos", aethered: "Watch then defend your understanding" },
    { others: "Multiple choice quiz", aethered: "AI oral examination" },
    { others: "Certificate of completion", aethered: "Proof of Intuition" },
    { others: "One path for everyone", aethered: "Adapts to how you think" },
    { others: "Move at your own pace", aethered: "Advance when you understand" },
  ];

  return (
    <div className="min-h-screen bg-white">
      {/* ── Navigation Bar ── */}
      <nav className="sticky top-0 z-20 bg-white/80 backdrop-blur-md border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="text-xl font-bold text-gray-900 tracking-tight">
            AetherED
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900 transition"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition"
            >
              Get Started
            </Link>
          </div>
        </div>
      </nav>

      {/* ── Hero Section ── */}
      <section className="px-4 sm:px-6 lg:px-8 pt-24 pb-20 sm:pt-32 sm:pb-28">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 leading-tight tracking-tight">
            Learn AI until you actually
            <br className="hidden sm:block" />
            understand it.
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-gray-500 max-w-2xl mx-auto leading-relaxed">
            Most platforms teach you to complete courses. We teach you until you
            can defend your understanding in a real conversation.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/signup"
              className="px-8 py-3.5 text-base font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 transition shadow-sm"
            >
              Start Learning Free
            </Link>
            <a
              href="#how-it-works"
              className="px-8 py-3.5 text-base font-semibold text-gray-700 rounded-xl border border-gray-300 hover:border-gray-400 hover:bg-gray-50 transition"
            >
              See how it works
            </a>
          </div>
        </div>
      </section>

      {/* ── How It Works ── */}
      <section id="how-it-works" className="bg-gray-50 px-4 sm:px-6 lg:px-8 py-20 sm:py-28">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-3xl font-bold text-gray-900 text-center tracking-tight">
            Not a course. A conversation.
          </h2>
          <div className="mt-14 grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Step 1: Watch */}
            <div className="bg-white rounded-2xl p-8 border border-gray-100 shadow-sm">
              <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center mb-5">
                <svg
                  className="w-6 h-6 text-blue-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15.91 11.672a.375.375 0 0 1 0 .656l-5.603 3.113a.375.375 0 0 1-.557-.328V8.887c0-.286.307-.466.557-.327l5.603 3.112Z"
                  />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Watch</h3>
              <p className="text-sm text-gray-500 leading-relaxed">
                Short, focused lessons where every concept is explained through
                something you already understand.
              </p>
            </div>

            {/* Step 2: Defend */}
            <div className="bg-white rounded-2xl p-8 border border-gray-100 shadow-sm">
              <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center mb-5">
                <svg
                  className="w-6 h-6 text-blue-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3Z"
                  />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Defend</h3>
              <p className="text-sm text-gray-500 leading-relaxed">
                After every lesson, an AI examines you in a real oral
                conversation. It finds exactly where your understanding breaks
                down.
              </p>
            </div>

            {/* Step 3: Prove */}
            <div className="bg-white rounded-2xl p-8 border border-gray-100 shadow-sm">
              <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center mb-5">
                <svg
                  className="w-6 h-6 text-blue-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 12.75 11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 0 1-1.043 3.296 3.745 3.745 0 0 1-3.296 1.043A3.745 3.745 0 0 1 12 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 0 1-3.296-1.043 3.745 3.745 0 0 1-1.043-3.296A3.745 3.745 0 0 1 3 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 0 1 1.043-3.296 3.746 3.746 0 0 1 3.296-1.043A3.746 3.746 0 0 1 12 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 0 1 3.296 1.043 3.745 3.745 0 0 1 1.043 3.296A3.745 3.745 0 0 1 21 12Z"
                  />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Prove</h3>
              <p className="text-sm text-gray-500 leading-relaxed">
                Walk away with a Proof of Intuition — something an employer can
                verify, not just a completion badge.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── The Difference Section ── */}
      <section className="px-4 sm:px-6 lg:px-8 py-20 sm:py-28">
        <div className="max-w-3xl mx-auto">
          <h2 className="text-3xl font-bold text-gray-900 text-center tracking-tight">
            Why existing platforms fail
          </h2>
          <div className="mt-12 rounded-2xl border border-gray-200 overflow-hidden">
            {/* Table Header */}
            <div className="grid grid-cols-2">
              <div className="px-6 py-4 bg-gray-50 border-b border-r border-gray-200">
                <p className="text-sm font-semibold text-gray-400">
                  Other platforms
                </p>
              </div>
              <div className="px-6 py-4 bg-blue-50/50 border-b border-gray-200">
                <p className="text-sm font-semibold text-blue-600">AetherED</p>
              </div>
            </div>
            {/* Table Rows */}
            {comparisons.map((row, i) => (
              <div
                key={i}
                className={`grid grid-cols-2 ${
                  i < comparisons.length - 1 ? "border-b border-gray-100" : ""
                }`}
              >
                <div className="px-6 py-4 border-r border-gray-100">
                  <p className="text-sm text-gray-400 line-through decoration-gray-300">
                    {row.others}
                  </p>
                </div>
                <div className="px-6 py-4">
                  <p className="text-sm text-gray-800 font-medium">
                    {row.aethered}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Final CTA ── */}
      <section className="bg-gray-50 px-4 sm:px-6 lg:px-8 py-20 sm:py-28">
        <div className="max-w-2xl mx-auto text-center">
          <h2 className="text-3xl font-bold text-gray-900 tracking-tight">
            Ready to actually understand AI?
          </h2>
          <div className="mt-8">
            <Link
              href="/signup"
              className="inline-block px-8 py-3.5 text-base font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 transition shadow-sm"
            >
              Start Learning Free
            </Link>
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="border-t border-gray-100 px-4 sm:px-6 lg:px-8 py-8">
        <p className="text-center text-sm text-gray-400">
          AetherED · Built by students, for students · Pune, India
        </p>
      </footer>
    </div>
  );
}
