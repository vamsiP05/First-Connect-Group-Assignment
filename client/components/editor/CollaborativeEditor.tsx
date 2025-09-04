import { useEffect, useMemo, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCursor from "@tiptap/extension-collaboration-cursor";
import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export type TransformAction = "shorten" | "lengthen" | "grammar" | "table";

export interface TransformPreview {
  original: string;
  suggestion: string;
  action: TransformAction;
}

export interface CollaborativeEditorProps {
  room: string;
  onApplyEdit?: (preview: TransformPreview) => void;
  onReady?: (api: { insertText: (text: string) => void; getSelectionText: () => string }) => void;
}

const colors = ["#EF4444", "#F59E0B", "#10B981", "#3B82F6", "#8B5CF6", "#EC4899", "#14B8A6"];

export function CollaborativeEditor({ room, onApplyEdit, onReady }: CollaborativeEditorProps) {
  const [selectionText, setSelectionText] = useState("");
  const [preview, setPreview] = useState<TransformPreview | null>(null);
  const [loading, setLoading] = useState(false);

  const { doc, provider, userName, userColor } = useMemo(() => {
    const d = new Y.Doc();
    const p = new WebsocketProvider("wss://demos.yjs.dev", room, d, { connect: true });
    const name = typeof window !== "undefined" ? localStorage.getItem("collab-name") || randomName() : randomName();
    const color = colors[Math.floor(Math.random() * colors.length)];
    return { doc: d, provider: p, userName: name, userColor: color };
  }, [room]);

  useEffect(() => {
    return () => {
      try { provider.destroy(); } catch {}
      try { doc.destroy(); } catch {}
    };
  }, [doc, provider]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ history: true }),
      Placeholder.configure({ placeholder: "Start typing… Use the right chat to ask AI or select text for smart tools." }),
      // Collaboration temporarily disabled due to runtime issue in this environment
      // Collaboration.configure({ document: doc }),
      // CollaborationCursor.configure({ provider, user: { name: userName, color: userColor } }),
    ],
    editorProps: {
      attributes: {
        class: cn(
          "prose prose-slate dark:prose-invert max-w-none",
          "focus:outline-none min-h-[50vh]",
        ),
      },
    },
    content: `<h2>Welcome to ChartWithAI</h2><p>Select any text to open the floating AI toolbar. Try commands like <em>Shorten</em>, <em>Lengthen</em>, <em>Fix grammar</em>, or <em>To table</em>.</p><p>You can also use the chat on the right to ask questions or run /agent web searches, then insert results back here.</p>`,
    onSelectionUpdate: ({ editor }) => {
      setSelectionText(editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, "\n"));
    },
    onCreate: ({ editor }) => {
      const api = {
        insertText: (text: string) => editor.chain().focus().insertContent(text).run(),
        getSelectionText: () => editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, "\n"),
      };
      onReady?.(api);
    },
  });

  async function requestTransform(action: TransformAction) {
    if (!editor) return;
    const from = editor.state.selection.from;
    const to = editor.state.selection.to;
    const selected = editor.state.doc.textBetween(from, to, "\n");
    if (!selected || from === to) return;

    setLoading(true);
    try {
      const res = await fetch("/api/transform", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: selected, action }),
      });
      const data = (await res.json()) as { suggestion: string };
      const p: TransformPreview = { original: selected, suggestion: data.suggestion, action };
      setPreview(p);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  function applyPreview() {
    if (!editor || !preview) return;
    editor.chain().focus().deleteSelection().insertContent(preview.suggestion).run();
    onApplyEdit?.(preview);
    setPreview(null);
  }

  return (
    <div className="h-full w-full">
      {editor && <SelectionToolbar
        visible={!!selectionText}
        onShorten={() => requestTransform("shorten")}
        onLengthen={() => requestTransform("lengthen")}
        onGrammar={() => requestTransform("grammar")}
        onTable={() => requestTransform("table")}
        disabled={!selectionText || loading}
      />}

      <div className="rounded-xl border bg-card shadow-sm p-4">
        <EditorContent editor={editor} className="tiptap" />
      </div>

      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>AI suggestion preview</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="text-sm text-muted-foreground mb-2">Original</div>
              <div className="rounded-md border p-3 whitespace-pre-wrap text-sm bg-muted/30">{preview?.original}</div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground mb-2">Suggestion</div>
              <div className="rounded-md border p-3 whitespace-pre-wrap text-sm bg-muted/30">{preview?.suggestion}</div>
            </div>
          </div>
          <DialogFooter>
            <div className="flex w-full justify-end gap-2">
              <Button variant="secondary" onClick={() => setPreview(null)}>Cancel</Button>
              <Button onClick={applyPreview}>Confirm & Apply</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SelectionToolbar({ visible, onShorten, onLengthen, onGrammar, onTable, disabled }: { visible: boolean; onShorten: () => void; onLengthen: () => void; onGrammar: () => void; onTable: () => void; disabled?: boolean }) {
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useEffect(() => {
    function update() {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed || !visible) { setPos(null); return; }
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      setPos({ left: rect.left + rect.width / 2, top: Math.max(10, rect.top - 8) + window.scrollY });
    }
    update();
    document.addEventListener("selectionchange", update);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      document.removeEventListener("selectionchange", update);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [visible]);

  if (!pos) return null;
  return (
    <div style={{ position: "absolute", left: pos.left, top: pos.top, transform: "translate(-50%, -100%)", zIndex: 50 }}>
      <div className="rounded-lg border bg-popover text-popover-foreground shadow-md p-1 flex gap-1">
        <Button size="sm" variant="ghost" onClick={onShorten} disabled={disabled}>Shorten</Button>
        <Button size="sm" variant="ghost" onClick={onLengthen} disabled={disabled}>Lengthen</Button>
        <Button size="sm" variant="ghost" onClick={onGrammar} disabled={disabled}>Fix grammar</Button>
        <Button size="sm" variant="ghost" onClick={onTable} disabled={disabled}>To table</Button>
      </div>
    </div>
  );
}

function randomName() {
  const animals = ["Panda","Wolf","Eagle","Otter","Lynx","Falcon","Dolphin","Koala","Tiger","Bear"];
  const adj = ["Swift","Calm","Brave","Clever","Sunny","Merry","Nimble","Kind","Bold","Bright"];
  return `${adj[Math.floor(Math.random()*adj.length)]} ${animals[Math.floor(Math.random()*animals.length)]}`;
}
