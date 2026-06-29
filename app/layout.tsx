import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AetherED — Learn AI until you actually understand it",
  description:
    "AI-powered Socratic viva platform. Watch focused lessons, defend your understanding in oral exams, and earn a Proof of Intuition.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
