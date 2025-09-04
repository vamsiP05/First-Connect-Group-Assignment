import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";

export type ChatMessage = { id: string; role: "user" | "assistant" | "agent"; content: string; tools?: string[]; suggestionForEditor?: string };

export interface ChatSidebarProps {
  onInsertToEditor: (text: string) => void;
  getSelectionText: () => string;
}

export function ChatSidebar({ onInsertToEditor, getSelectionText }: ChatSidebarProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length]);

  const canApplySelection = useMemo(() => !!getSelectionText(), [getSelectionText]);

  async function handleSend() {
    const text = input.trim();
    if (!text) return;
    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: "user", content: text };
    setMessages((m) => [...m, userMsg]);
    setInput("");

    // Agent mode
    if (text.startsWith("/agent ")) {
      setLoading(true);
      const q = text.replace("/agent", "").trim();
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        const data = (await res.json()) as { summary: string };
        const agentMsg: ChatMessage = { id: crypto.randomUUID(), role: "agent", content: data.summary, tools: ["web-search"], suggestionForEditor: data.summary };
        setMessages((m) => [...m, agentMsg]);
      } catch (e) {
        setMessages((m) => [...m, { id: crypto.randomUUID(), role: "assistant", content: "Agent failed to search the web." }]);
      } finally {
        setLoading(false);
      }
      return;
    }

    // Regular AI chat
    setLoading(true);
    try {
      const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: [...messages, userMsg].map(({ role, content }) => ({ role, content })), selection: getSelectionText() }) });
      const data = (await res.json()) as { content: string };
      const aiMsg: ChatMessage = { id: crypto.randomUUID(), role: "assistant", content: data.content };
      setMessages((m) => [...m, aiMsg]);
    } catch (e) {
      setMessages((m) => [...m, { id: crypto.randomUUID(), role: "assistant", content: "I hit an error answering. Try again." }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="h-full flex flex-col border-l bg-sidebar">
      <div className="p-4 border-b">
        <h2 className="text-sm font-semibold">AI Assistant</h2>
        <p className="text-xs text-muted-foreground">Ask anything. Use /agent to search the web.</p>
      </div>
      <ScrollArea className="flex-1" ref={scrollRef as any}>
        <div className="p-4 space-y-3">
          {messages.map((m) => (
            <div key={m.id} className={m.role !== "user" ? "" : "text-right"}>
              <div className={`inline-block max-w-[85%] rounded-lg px-3 py-2 text-sm ${m.role === "user" ? "bg-primary text-primary-foreground" : m.role === "agent" ? "bg-amber-100 dark:bg-amber-900/30 border-amber-300 border text-amber-900 dark:text-amber-200" : "bg-muted"}`}>
                {m.content}
              </div>
              {m.suggestionForEditor && (
                <div className="mt-2 flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => onInsertToEditor(m.suggestionForEditor!)}>Insert into editor</Button>
                </div>
              )}
            </div>
          ))}
        </div>
      </ScrollArea>
      <div className="p-3 border-t space-y-2">
        <div className="flex gap-2">
          <Input placeholder="Type a message (/agent query)" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }} />
          <Button onClick={handleSend} disabled={loading}>Send</Button>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={!canApplySelection} onClick={async () => {
            const selection = getSelectionText();
            if (!selection) return;
            const res = await fetch("/api/transform", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: selection, action: "grammar" }) });
            const data = await res.json();
            const msg: ChatMessage = { id: crypto.randomUUID(), role: "assistant", content: "Suggested edit for your selection:", suggestionForEditor: data.suggestion };
            setMessages((m) => [...m, msg]);
          }}>Fix selection with AI</Button>
          <Button variant="outline" size="sm" onClick={() => onInsertToEditor("\n\n# Note\nThis was inserted by the AI assistant.\n")}>Insert note</Button>
        </div>
      </div>
    </div>
  );
}
