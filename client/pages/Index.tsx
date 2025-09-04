import { AppShell } from "@/components/layout/AppShell";
import { useRef } from "react";
import { ErrorBoundary } from "@/components/util/ErrorBoundary";
import { CollaborativeEditor } from "@/components/editor/CollaborativeEditor";
import { ChatSidebar } from "@/components/ai/ChatSidebar";

export default function Index() {
  const editorApi = useRef<{ insertText: (t: string) => void; getSelectionText: () => string } | null>(null);

  return (
    <AppShell>
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-6">
        <div>
          <div className="mb-4 p-10 pb-4">
            <h1 className="text-3xl font-bold">LiveCollab AI</h1>
            <p className="text-muted-foreground">Collaborative editor with AI tools.</p>
          </div>
          <ErrorBoundary name="Editor">
            <CollaborativeEditor room={getRoom()} onReady={(api) => (editorApi.current = api)} />
          </ErrorBoundary>
        </div>
        <aside className="h-[70vh] lg:h-[calc(100vh-200px)] rounded-xl overflow-hidden shadow-sm">
          <ErrorBoundary name="Chat">
            <ChatSidebar onInsertToEditor={(t) => editorApi.current?.insertText(t)} getSelectionText={() => editorApi.current?.getSelectionText() || ""} />
          </ErrorBoundary>
        </aside>
      </div>
    </AppShell>
  );
}

function getRoom() {
  const url = new URL(window.location.href);
  const r = url.searchParams.get("room") || "main";
  return `live-collab-${r}`;
}
