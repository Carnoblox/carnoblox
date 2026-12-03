import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { checkIsOwner } from "@/lib/social.functions";
import { listManagedUsers, setUserRole } from "@/lib/games.functions";
import { listGenres, createGenre, deleteGenre, grantBlocktals } from "@/lib/currency.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { ArrowLeft, Download, Crown, Tags, Users, ShieldPlus, Trash2, Plus } from "lucide-react";
import { BlocktalIcon } from "@/components/blocktal-icon";
import { toast } from "sonner";

const OWNER_EMAIL = "samueldejesussouza524@gmail.com";
const ROLES = ["admin", "moderator", "uploader"] as const;
type Role = typeof ROLES[number];

export const Route = createFileRoute("/owner")({
  head: () => ({ meta: [
    { title: "Owner — Carnoblox Store" },
    { name: "description", content: "Ferramentas reservadas ao dono da Carnoblox Store." },
    { property: "og:title", content: "Owner — Carnoblox Store" },
    { property: "og:description", content: "Gestão de categorias, permissões e exportação da loja." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex,nofollow" },
  ] }),
  component: OwnerPage,
});

function OwnerPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const ownerFn = useServerFn(checkIsOwner);
  const ownerQ = useQuery({ queryKey: ["isOwner", user?.id], queryFn: () => ownerFn(), enabled: !!user });
  const [busy, setBusy] = useState(false);

  const listUsersFn = useServerFn(listManagedUsers);
  const setRoleFn = useServerFn(setUserRole);
  const genresFn = useServerFn(listGenres);
  const createGenreFn = useServerFn(createGenre);
  const deleteGenreFn = useServerFn(deleteGenre);
  const grantFn = useServerFn(grantBlocktals);
  const qc = useQueryClient();

  const isOwner = ownerQ.data?.isOwner;

  const usersQ = useQuery({ queryKey: ["managedUsers"], queryFn: () => listUsersFn(), enabled: !!isOwner });
  const genresQ = useQuery({ queryKey: ["genres"], queryFn: () => genresFn(), enabled: !!isOwner });

  const [newGenre, setNewGenre] = useState("");
  const [newGenreType, setNewGenreType] = useState<"app" | "game">("game");
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [grantEmail, setGrantEmail] = useState("");
  const [grantAmount, setGrantAmount] = useState(10);

  useEffect(() => { if (!loading && !user) navigate({ to: "/login" }); }, [user, loading, navigate]);

  if (loading || ownerQ.isLoading) return <div className="p-12 text-center text-muted-foreground">…</div>;
  if (!isOwner) {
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
      toast.info("Gerando .zip…");
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) throw new Error("Sessão expirada");
      const res = await fetch("/api/admin/export", { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error(`Falha (${res.status})`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `carnoblox-store-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      toast.success("Download iniciado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao exportar");
    } finally { setBusy(false); }
  };

  const handleCreateGenre = async () => {
    if (!newGenre.trim()) return;
    try {
      await createGenreFn({ data: { name: newGenre.trim(), itemType: newGenreType } });
      setNewGenre("");
      qc.invalidateQueries({ queryKey: ["genres"] });
      toast.success(newGenreType === "app" ? "Categoria de app criada" : "Gênero de jogo criado");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  };

  const handleDelGenre = async (id: string) => {
    if (!confirm("Excluir esta categoria?")) return;
    try {
      await deleteGenreFn({ data: { id } });
      qc.invalidateQueries({ queryKey: ["genres"] });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  };

  const handleToggleRole = async (email: string, role: Role, has: boolean) => {
    try {
      await setRoleFn({ data: { email, role, action: has ? "remove" : "add" } });
      qc.invalidateQueries({ queryKey: ["managedUsers"] });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  };

  const handlePromote = async () => {
    if (!newAdminEmail) return;
    try {
      await setRoleFn({ data: { email: newAdminEmail, role: "admin", action: "add" } });
      toast.success("Promovido a admin");
      setNewAdminEmail("");
      qc.invalidateQueries({ queryKey: ["managedUsers"] });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  };

  const handleGrant = async () => {
    if (!grantEmail || !grantAmount) return;
    try {
      const r = await grantFn({ data: { email: grantEmail, amount: grantAmount } });
      toast.success(`Concedido. Saldo: ${r.blocktals}`);
      setGrantEmail("");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  };

  return (
    <div className="mx-auto max-w-3xl px-6 py-10 space-y-8">
      <div>
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6">
          <ArrowLeft className="h-4 w-4" /> Voltar
        </Link>
        <h1 className="text-3xl font-bold flex items-center gap-2"><Crown className="h-7 w-7 text-primary" /> Painel do Owner</h1>
        <p className="text-muted-foreground mt-1">Ferramentas reservadas ao dono do site.</p>
      </div>

      {/* Categorias */}
      <section className="rounded-2xl border border-border bg-card/50 p-6">
        <h2 className="text-xl font-semibold flex items-center gap-2"><Tags className="h-5 w-5" /> Categorias e gêneros</h2>
        <p className="text-sm text-muted-foreground mt-1">Crie categorias de apps e gêneros de jogos. As listas ficam separadas na publicação.</p>
        <div className="grid gap-2 mt-4 sm:grid-cols-[150px_1fr_auto]">
          <select value={newGenreType} onChange={(e) => setNewGenreType(e.target.value as "app" | "game")} className="h-9 rounded-md border border-input bg-background px-3 text-sm" aria-label="Tipo da categoria">
            <option value="game">Jogo</option>
            <option value="app">App</option>
          </select>
          <Input value={newGenre} onChange={(e) => setNewGenre(e.target.value)} maxLength={40} placeholder={newGenreType === "app" ? "Ex: Ferramentas" : "Ex: MMORPG"} />
          <Button onClick={handleCreateGenre} disabled={!newGenre.trim()} className="gap-1"><Plus className="h-4 w-4" /> Criar</Button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {genresQ.data?.map((g) => (
            <span key={g.id} className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1 text-sm">
              <span className="text-[10px] uppercase text-muted-foreground">{g.item_type === "app" ? "App" : "Jogo"}</span>
              {g.name}
              <button onClick={() => handleDelGenre(g.id)} className="text-destructive ml-1" aria-label="Excluir">
                <Trash2 className="h-3 w-3" />
              </button>
            </span>
          ))}
          {genresQ.data?.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma categoria ainda.</p>}
        </div>
      </section>

      {/* Permissões */}
      <section className="rounded-2xl border border-border bg-card/50 p-6">
        <h2 className="text-xl font-semibold flex items-center gap-2"><Users className="h-5 w-5" /> Permissões</h2>
        <p className="text-sm text-muted-foreground mt-1">Atribua admin, moderator ou uploader aos usuários cadastrados.</p>
        <div className="flex gap-2 mt-4">
          <Input type="email" placeholder="email@exemplo.com" value={newAdminEmail} onChange={(e) => setNewAdminEmail(e.target.value)} />
          <Button onClick={handlePromote} disabled={!newAdminEmail} className="gap-1"><ShieldPlus className="h-4 w-4" /> Tornar admin</Button>
        </div>
        <div className="mt-4 space-y-2">
          {usersQ.data?.map((u) => (
            <div key={u.user_id} className="rounded-lg border border-border bg-card/40 p-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-sm truncate">
                  {u.email ?? u.user_id}
                  {u.email === OWNER_EMAIL && <Badge variant="default" className="ml-2 text-[10px]">owner</Badge>}
                </span>
                <div className="flex gap-3">
                  {ROLES.map((r) => {
                    const has = u.roles.includes(r);
                    const locked = u.email === OWNER_EMAIL && r === "admin";
                    return (
                      <label key={r} className={`flex items-center gap-1.5 text-xs ${locked ? "opacity-50" : "cursor-pointer"}`}>
                        <Checkbox checked={has} disabled={locked || !u.email}
                          onCheckedChange={() => u.email && handleToggleRole(u.email, r, has)} />
                        {r}
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
          {usersQ.data?.length === 0 && <p className="text-xs text-muted-foreground">Nenhum usuário com permissões ainda.</p>}
        </div>
      </section>

      {/* Blocktals */}
      <section className="rounded-2xl border border-border bg-card/50 p-6">
        <h2 className="text-xl font-semibold flex items-center gap-2"><BlocktalIcon className="h-5 w-5" /> Conceder Blocktals</h2>
        <p className="text-sm text-muted-foreground mt-1">Adicione (ou remova com número negativo) Blocktals de um usuário.</p>
        <div className="grid grid-cols-[1fr_120px_auto] gap-2 mt-4">
          <div>
            <Label htmlFor="ge" className="text-xs">Email</Label>
            <Input id="ge" type="email" value={grantEmail} onChange={(e) => setGrantEmail(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="ga" className="text-xs">Quantia</Label>
            <Input id="ga" type="number" value={grantAmount} onChange={(e) => setGrantAmount(parseInt(e.target.value) || 0)} />
          </div>
          <Button onClick={handleGrant} disabled={!grantEmail || !grantAmount} className="self-end">Aplicar</Button>
        </div>
      </section>

      {/* Export ZIP */}
      <section className="rounded-2xl border border-border bg-card/50 p-6">
        <h2 className="text-xl font-semibold flex items-center gap-2"><Download className="h-5 w-5" /> Exportar site completo (.zip)</h2>
        <p className="text-sm text-muted-foreground mt-2">
          Gera um ZIP com HTML, CSS, JS, capas, <strong>todos os APKs de apps e jogos</strong>, perfis públicos, suporte e changelog. Pode ser grande.
        </p>
        <Button onClick={handleExport} disabled={busy} className="mt-4">
          <Download className="h-4 w-4" /> {busy ? "Gerando..." : "Baixar .zip"}
        </Button>
      </section>
    </div>
  );
}
