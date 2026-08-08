"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/web/components/ui/button";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
      <AlertTriangle className="size-8 text-destructive" />
      <h1 className="text-h2 font-heading text-foreground">Something went wrong</h1>
      <p className="max-w-sm text-body text-muted-foreground">
        An unexpected error occurred. You can try again or head back to the dashboard.
      </p>
      {process.env.NODE_ENV === "development" && (
        <p className="max-w-md text-caption text-destructive/80">{error.message}</p>
      )}
      <div className="mt-2 flex items-center gap-3">
        <Button onClick={() => reset()}>Try again</Button>
        <Button variant="outline" nativeButton={false} render={<Link href="/dashboard" />}>
          Back to dashboard
        </Button>
      </div>
    </div>
  );
}
