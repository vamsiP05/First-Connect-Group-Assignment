import { PropsWithChildren } from "react";
import { cn } from "@/lib/utils";

export function AppShell({ children }: PropsWithChildren<{ className?: string }>) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-[hsl(var(--app-from))] to-[hsl(var(--app-to))]">
      <header className="backdrop-blur supports-[backdrop-filter]:bg-black/5 sticky top-0 z-20 border-b border-white/10">
        <div className="mx-auto max-w-7xl px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-4">
  {/* The pure CSS triangle */}
          <div className="h-0 w-0 border-l-[16px] border-r-[16px] border-b-[32px] border-l-transparent border-r-transparent border-b-yellow-400" />
          <div className="leading-tight">
          <div className="font-extrabold tracking-tight text-lg">ChartWithAI</div>
          <div className="text-xs text-muted-foreground"> Edit with AI</div>
         </div>
        </div>
          <div className="hidden md:flex items-center gap-2 text-xs text-muted-foreground">
            <span className="rounded-full border px-2 py-1 bg-background/60">Select text → AI tools</span>
            <span className="rounded-full border px-2 py-1 bg-background/60">/agent query → web search</span>
          </div>
        </div>
      </header>
      <main className={cn("mx-auto max-w-7xl px-4 py-6")}>{children}</main>
      <footer className="mt-8 py-6 text-center text-xs text-muted-foreground">
        Built for the Test Assignment • Rooms are collaborative via Y.js demo server
      </footer>
    </div>
  );
}
