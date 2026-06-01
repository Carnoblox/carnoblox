import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  listChangelog, addChangelogEntry, deleteChangelogEntry,
} from "@/lib/games.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { History, Trash2, Plus } from "lucide-react";
import { toast } from "sonner";

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString("pt-BR", {
      day: "2-digit", month: "short", year: "numeric",
    });
  } catch { return iso; }
}

/** Public timeline (used in /game/$slug) */
export function ChangelogTimeline({ gameId }: { gameId: string }) {
  const listFn = useServerFn(listChangelog);
  const q = useQuery({
    queryKey: ["changelog", gameId],
    queryFn: () => listFn({ data: { gameId } }),
  });

  if (q.isLoading) return <p className="text-sm text-muted-foreground">Carregando histórico...</p>;
  if (!q.data || q.data.length === 0) {
    return <p className="text-sm text-muted-foreground">Sem histórico de versões ainda.</p>;
  }

  return (
    <ol className="relative border-l border-border ml-2 space-y-5">
      {q.data.map((c) => (
        <li key={c.id} className="ml-4">
          <span className="absolute -left-1.5 h-3 w-3 rounded-full bg-primary shadow-glow" />
          <div className="flex items-baseline gap-3 flex-wrap">
            <span className="font-semibold text-foreground">v{c.version}</span>
            <span className="text-xs text-muted-foreground">{formatDate(c.released_at)}</span>
          </div>
          <p className="mt-1 text-sm text-foreground/80 whitespace-pre-line leading-relaxed">
            {c.notes}
          </p>
        </li>
      ))}
    </ol>
  );
}

/** Admin editor (used in admin page edit dialog) */
export function ChangelogEditor({ gameId }: { gameId: string }) {
  const listFn = useServerFn(listChangelog);
  const addFn = useServerFn(addChangelogEntry);
  const delFn = useServerFn(deleteChangelogEntry);
  const qc = useQueryClient();
  const [version, setVersion] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const q = useQuery({
    queryKey: ["changelog", gameId],
    queryFn: () => listFn({ data: { gameId } }),
  });

  const handleAdd = async () => {
    if (!version || !notes) return;
    try {
      setBusy(true);
      await addFn({ data: { gameId, version, notes } });
      setVersion(""); setNotes("");
      qc.invalidateQueries({ queryKey: ["changelog", gameId] });
      toast.success("Entrada adicionada");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro");
    } finally { setBusy(false); }
  };

  const handleDel = async (id: string) => {
    if (!confirm("Excluir esta entrada?")) return;
    try {
      await delFn({ data: { id } });
      qc.invalidateQueries({ queryKey: ["changelog", gameId] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro");
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border bg-card/40 p-3 space-y-2">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-primary" />
          <h4 className="text-sm font-semibold">Nova entrada</h4>
        </div>
        <div>
          <Label className="text-xs">Versão</Label>
          <Input value={version} onChange={(e) => setVersion(e.target.value)} placeholder="1.2.0" className="mt-1 h-8" />
        </div>
        <div>
          <Label className="text-xs">Notas</Label>
          <Textarea
            value={notes} onChange={(e) => setNotes(e.target.value)}
            rows={3} placeholder="O que mudou nesta versão..."
            className="mt-1"
          />
        </div>
        <Button size="sm" onClick={handleAdd} disabled={busy || !version || !notes} className="gap-1">
          <Plus className="h-3.5 w-3.5" /> Adicionar
        </Button>
      </div>

      <div className="space-y-2 max-h-60 overflow-y-auto">
        {q.data?.map((c) => (
          <div key={c.id} className="flex gap-3 items-start rounded-md border border-border bg-card/30 p-2.5">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold">v{c.version} <span className="text-xs text-muted-foreground font-normal ml-2">{formatDate(c.released_at)}</span></p>
              <p className="text-xs text-foreground/70 whitespace-pre-line line-clamp-3">{c.notes}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => handleDel(c.id)} className="text-destructive h-7 w-7 p-0">
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        ))}
        {q.data?.length === 0 && (
          <p className="text-xs text-muted-foreground text-center py-3">Sem entradas.</p>
        )}
      </div>
    </div>
  );
}
