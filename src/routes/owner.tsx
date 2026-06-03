import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { checkIsOwner } from "@/lib/social.functions";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Download, Crown } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/owner")({
  head: () => ({ meta: [{ title: "Owner — Carnoblox Games" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: OwnerPage,
});

function OwnerPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const ownerFn = useServerFn(checkIsOwner);
  const ownerQ = useQuery({ queryKey: ["isOwner", user?.id], queryFn: () => ownerFn(), enabled: !!user });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/login" });
  }, [user, loading, navigate]);

  if (loading || ownerQ.isLoading) return <div className="p-12 text-center text-muted-foreground">…</div>;
  if (!ownerQ.data?.isOwner) {
    return (
      <div className="p-12 text-center">
        <p className="text-destructive">Acesso restrito ao owner.</p>
        <Link to="/" className="text-sm text-muted-foreground mt-4 inline-block">Voltar</Link>
      </div>
    );
  }

  const handleExport = async () => {
    try {
      setBusy(true);
      toast.info("Gerando .zip… pode demorar (baixa todos os APKs).");
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) throw new Error("Sessão expirada");
      const res = await fetch("/api/admin/export", { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error(`Falha (${res.status})`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `carnoblox-games-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      toast.success("Download iniciado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao exportar");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6">
        <ArrowLeft className="h-4 w-4" /> Voltar
      </Link>
      <h1 className="text-3xl font-bold flex items-center gap-2"><Crown className="h-7 w-7 text-primary" /> Painel do Owner</h1>
      <p className="text-muted-foreground mt-1">Ferramentas reservadas ao dono do site.</p>

      <section className="mt-8 rounded-2xl border border-border bg-card/50 p-6">
        <h2 className="text-xl font-semibold flex items-center gap-2"><Download className="h-5 w-5" /> Exportar site completo (.zip)</h2>
        <p className="text-sm text-muted-foreground mt-2">
          Gera um ZIP com HTML, CSS, JS, capas, <strong>todos os APKs</strong>, perfis públicos, chats não, suporte e changelog. Pode ser grande.
        </p>
        <Button onClick={handleExport} disabled={busy} className="mt-4">
          <Download className="h-4 w-4" /> {busy ? "Gerando..." : "Baixar .zip"}
        </Button>
      </section>
    </div>
  );
}
