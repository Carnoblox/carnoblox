import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { BlocktalIcon } from "@/components/blocktal-icon";
import { getMyBalance, purchaseBlocktals, PACKAGES } from "@/lib/currency.functions";
import { useAuth } from "@/hooks/use-auth";
import { Link } from "@tanstack/react-router";

export function BlocktalBadge({ compact = false }: { compact?: boolean }) {
  const { user } = useAuth();
  const balFn = useServerFn(getMyBalance);
  const balQ = useQuery({
    queryKey: ["blocktals", user?.id],
    queryFn: () => balFn(),
    enabled: !!user,
  });

  if (!user) return null;
  const amount = balQ.data?.blocktals ?? 0;

  return (
    <div className="flex items-center gap-1 rounded-full border border-primary/30 bg-card/60 pl-2 pr-1 py-0.5 shadow-sm">
      <BlocktalIcon className="h-4 w-4" />
      <span className="text-xs font-semibold tabular-nums min-w-[1.5ch] text-center">{amount}</span>
      {!compact && <BuyDialog>
        <button aria-label="Comprar Blocktals"
          className="ml-0.5 h-5 w-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center hover:bg-primary/90">
          <Plus className="h-3 w-3" />
        </button>
      </BuyDialog>}
    </div>
  );
}

export function BuyDialog({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const buyFn = useServerFn(purchaseBlocktals);
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);

  const buy = async (id: "starter" | "basic" | "plus" | "mega") => {
    try {
      setBusy(id);
      const r = await buyFn({ data: { packageId: id } });
      qc.invalidateQueries({ queryKey: ["blocktals"] });
      qc.invalidateQueries({ queryKey: ["blocktalHistory"] });
      toast.success(`+${PACKAGES.find(p => p.id === id)!.blocktals} Blocktals! Saldo: ${r.blocktals}`);
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BlocktalIcon className="h-6 w-6" /> Comprar Blocktals
          </DialogTitle>
          <DialogDescription>
            Use Blocktals para personalizar sua conta. Hoje servem para trocar seu @ (5 Blocktals por troca). Mais usos em breve.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3 mt-2">
          {PACKAGES.map((p) => (
            <button
              key={p.id}
              onClick={() => buy(p.id)}
              disabled={!!busy}
              className="group relative rounded-xl border border-border bg-card-gradient hover:border-primary/60 hover:shadow-glow p-4 text-left transition disabled:opacity-50"
            >
              <BlocktalIcon className="h-9 w-9 mb-2" />
              <p className="text-lg font-bold flex items-center gap-1">{p.blocktals} <span className="text-xs text-muted-foreground font-normal">Blocktals</span></p>
              <p className="text-sm text-primary mt-1">R$ {p.priceBRL.toFixed(2).replace(".", ",")}</p>
              {busy === p.id && <span className="absolute inset-0 grid place-items-center bg-background/60 text-xs">Processando…</span>}
            </button>
          ))}
        </div>

        <p className="text-[11px] text-muted-foreground flex items-start gap-1 mt-3">
          <Sparkles className="h-3 w-3 text-primary flex-shrink-0 mt-0.5" />
          Pagamento real ainda não está integrado — por enquanto a compra é creditada na hora para testes.
        </p>
        <p className="text-[11px] text-muted-foreground">
          Ver histórico no <Link to="/profile" className="text-primary hover:underline" onClick={() => setOpen(false)}>perfil</Link>.
        </p>
      </DialogContent>
    </Dialog>
  );
}
