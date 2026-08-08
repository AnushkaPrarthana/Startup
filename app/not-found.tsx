import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/web/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
      <SearchX className="size-8 text-muted-foreground" />
      <h1 className="text-h2 font-heading text-foreground">Page not found</h1>
      <p className="max-w-sm text-body text-muted-foreground">
        The page you&rsquo;re looking for doesn&rsquo;t exist or may have been moved.
      </p>
      <Button className="mt-2" nativeButton={false} render={<Link href="/dashboard" />}>
        Back to Dashboard
      </Button>
    </div>
  );
}
