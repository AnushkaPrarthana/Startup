import type { Metadata } from "next";
import "./globals.css";
import { Geist, Geist_Mono, Playfair_Display } from "next/font/google";
import { cn } from "@/packages/utils/cn";
import { ThemeProvider } from "@/web/components/shared/theme-provider";
import { TooltipProvider } from "@/web/components/ui/tooltip";

const geistSans = Geist({ subsets: ["latin"], variable: "--font-sans" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" });
const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-serif",
});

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
    <html
      lang="en"
      className={cn(
        "font-sans",
        geistSans.variable,
        geistMono.variable,
        playfairDisplay.variable
      )}
      suppressHydrationWarning
    >
      <body className="antialiased">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <TooltipProvider>{children}</TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
