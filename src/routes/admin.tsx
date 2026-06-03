import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  checkIsAdmin,
  createUploadUrls,
  saveGame,
  updateGame,
  listGames,
  deleteGame,
  setFeatured,
  listManagedUsers,
  setUserRole,
} from "@/lib/games.functions";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { ChangelogEditor } from "@/components/changelog-section";
import { toast } from "sonner";
import { Trash2, Upload, Edit, Star, StarOff, Download, ShieldPlus, Users } from "lucide-react";

type Role = "admin" | "moderator" | "uploader";
const ALL_ROLES: Role[] = ["admin", "moderator", "uploader"];

const OWNER_EMAIL = "samueldejesussouza524@gmail.com";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Admin — Carnoblox Games" },
      { name: "description", content: "Painel restrito de administração do Carnoblox Games." },
      { name: "robots", content: "noindex, nofollow" },
    ],
    links: [{ rel: "canonical", href: "/admin" }],
  }),
  component: AdminPage,
});

type GameRow = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  version: string | null;
  size_bytes: number | null;
  cover_url: string | null;
  featured: boolean;
  genre: string | null;
  age_rating: string | null;
  downloads_count: number;
};

function AdminPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const checkFn = useServerFn(checkIsAdmin);
  const createUrlsFn = useServerFn(createUploadUrls);
  const saveFn = useServerFn(saveGame);
  const updateFn = useServerFn(updateGame);
  const listFn = useServerFn(listGames);
  const deleteFn = useServerFn(deleteGame);
  const featuredFn = useServerFn(setFeatured);
  const listUsersFn = useServerFn(listManagedUsers);
  const setRoleFn = useServerFn(setUserRole);
  const qc = useQueryClient();

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/login" });
  }, [user, loading, navigate]);

  const isOwner = user?.email === OWNER_EMAIL;

  const adminQ = useQuery({
    queryKey: ["isAdmin", user?.id],
    queryFn: () => checkFn(),
    enabled: !!user,
  });

  const gamesQ = useQuery({ queryKey: ["games"], queryFn: () => listFn() });

  const usersQ = useQuery({
    queryKey: ["managedUsers"],
    queryFn: () => listUsersFn(),
    enabled: !!user && isOwner,
  });

  // upload form
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [version, setVersion] = useState("");
  const [packageName, setPackageName] = useState("");
  const [genre, setGenre] = useState("");
  const [ageRating, setAgeRating] = useState<"" | "L" | "10" | "12" | "14" | "16" | "18">("");
  const [apkFile, setApkFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<string | null>(null);

  // edit dialog
  const [editing, setEditing] = useState<GameRow | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editVersion, setEditVersion] = useState("");
  const [editPkg, setEditPkg] = useState("");
  const [editGenre, setEditGenre] = useState("");
  const [editAge, setEditAge] = useState<"" | "L" | "10" | "12" | "14" | "16" | "18">("");
  const [editCover, setEditCover] = useState<File | null>(null);
  const [editApk, setEditApk] = useState<File | null>(null);

  // admin mgmt
  const [newAdminEmail, setNewAdminEmail] = useState("");

  const openEdit = (g: GameRow & { genre?: string | null; age_rating?: string | null }) => {
    setEditing(g);
    setEditTitle(g.title);
    setEditDesc(g.description ?? "");
    setEditVersion(g.version ?? "");
    setEditPkg("");
    setEditGenre(g.genre ?? "");
    setEditAge((g.age_rating ?? "") as typeof editAge);
    setEditCover(null);
    setEditApk(null);
  };

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!apkFile || !title) return;
    try {
      setProgress("Preparando upload...");
      const urls = await createUrlsFn({
        data: { title, apkFileName: apkFile.name, coverFileName: coverFile?.name },
      });
      setProgress(`Enviando APK (${(apkFile.size / 1024 / 1024).toFixed(1)} MB)...`);
      const apkUp = await supabase.storage.from("apks")
        .uploadToSignedUrl(urls.apk.path, urls.apk.token, apkFile, {
          contentType: "application/vnd.android.package-archive",
        });
      if (apkUp.error) throw apkUp.error;

      let coverPath: string | undefined;
      if (coverFile && urls.cover) {
        setProgress("Enviando capa...");
        const c = await supabase.storage.from("covers")
          .uploadToSignedUrl(urls.cover.path, urls.cover.token, coverFile, { contentType: coverFile.type });
        if (c.error) throw c.error;
        coverPath = urls.cover.path;
      }

      await saveFn({
        data: {
          slug: urls.slug, title,
          description: description || undefined,
          version: version || undefined,
          packageName: packageName || undefined,
          sizeBytes: apkFile.size,
          apkPath: urls.apk.path,
          coverPath,
          genre: genre || undefined,
          ageRating: ageRating || undefined,
        },
      });

      toast.success("Jogo publicado!");
      setTitle(""); setDescription(""); setVersion(""); setPackageName("");
      setGenre(""); setAgeRating("");
      setApkFile(null); setCoverFile(null);
      qc.invalidateQueries({ queryKey: ["games"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha no upload");
    } finally {
      setProgress(null);
    }
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    try {
      setProgress("Salvando...");
      let coverPath: string | undefined;
      let apkPath: string | undefined;
      let sizeBytes: number | undefined;

      if (editCover || editApk) {
        const urls = await createUrlsFn({
          data: {
            title: editTitle,
            apkFileName: editApk?.name ?? "placeholder.apk",
            coverFileName: editCover?.name,
          },
        });
        if (editApk) {
          setProgress("Enviando novo APK...");
          const r = await supabase.storage.from("apks")
            .uploadToSignedUrl(urls.apk.path, urls.apk.token, editApk, {
              contentType: "application/vnd.android.package-archive",
            });
          if (r.error) throw r.error;
          apkPath = urls.apk.path;
          sizeBytes = editApk.size;
        }
        if (editCover && urls.cover) {
          setProgress("Enviando nova capa...");
          const r = await supabase.storage.from("covers")
            .uploadToSignedUrl(urls.cover.path, urls.cover.token, editCover, { contentType: editCover.type });
          if (r.error) throw r.error;
          coverPath = urls.cover.path;
        }
      }

      await updateFn({
        data: {
          id: editing.id,
          title: editTitle,
          description: editDesc || undefined,
          version: editVersion || undefined,
          packageName: editPkg || undefined,
          coverPath, apkPath, sizeBytes,
          genre: editGenre || undefined,
          ageRating: editAge || undefined,
        },
      });
      toast.success("Atualizado");
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["games"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro");
    } finally {
      setProgress(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Excluir este jogo?")) return;
    try {
      await deleteFn({ data: { id } });
      toast.success("Excluído");
      qc.invalidateQueries({ queryKey: ["games"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro");
    }
  };

  const handleFeature = async (g: GameRow) => {
    try {
      await featuredFn({ data: { id: g.id, featured: !g.featured } });
      qc.invalidateQueries({ queryKey: ["games"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro");
    }
  };

  const handleToggleRole = async (email: string, role: Role, currentlyHas: boolean) => {
    try {
      await setRoleFn({ data: { email, role, action: currentlyHas ? "remove" : "add" } });
      qc.invalidateQueries({ queryKey: ["managedUsers"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro");
    }
  };

  const handlePromote = async () => {
    if (!newAdminEmail) return;
    try {
      await setRoleFn({ data: { email: newAdminEmail, role: "admin", action: "add" } });
      toast.success("Promovido a admin");
      setNewAdminEmail("");
      qc.invalidateQueries({ queryKey: ["managedUsers"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro");
    }
  };



  if (loading || adminQ.isLoading) {
    return <div className="p-12 text-center text-muted-foreground">Carregando...</div>;
  }
  if (!adminQ.data?.isAdmin) {
    return (
      <div className="p-12 text-center">
        <p className="text-destructive">Acesso restrito. Apenas o admin.</p>
        <Link to="/" className="text-sm text-muted-foreground hover:text-foreground mt-4 inline-block">Voltar</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-bold">Painel admin</h1>
        <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">← Site</Link>
      </div>

      {/* Upload */}
      <form onSubmit={handleUpload} className="rounded-2xl border border-border bg-card-gradient p-6 shadow-card space-y-4">
        <h2 className="text-xl font-semibold flex items-center gap-2"><Upload className="h-5 w-5" /> Novo jogo</h2>
        <div>
          <Label htmlFor="title">Título *</Label>
          <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} className="mt-1" />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label htmlFor="version">Versão</Label>
            <Input id="version" value={version} onChange={(e) => setVersion(e.target.value)} placeholder="1.0" className="mt-1" />
          </div>
          <div>
            <Label htmlFor="pkg">Package</Label>
            <Input id="pkg" value={packageName} onChange={(e) => setPackageName(e.target.value)} placeholder="com.example.game" className="mt-1" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label htmlFor="genre">Gênero</Label>
            <Input id="genre" value={genre} onChange={(e) => setGenre(e.target.value)} placeholder="Ação, RPG, Casual…" maxLength={40} className="mt-1" />
          </div>
          <div>
            <Label htmlFor="age">Classificação etária</Label>
            <select id="age" value={ageRating} onChange={(e) => setAgeRating(e.target.value as typeof ageRating)}
              className="mt-1 w-full h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="">—</option>
              <option value="L">Livre</option>
              <option value="10">10+</option>
              <option value="12">12+</option>
              <option value="14">14+</option>
              <option value="16">16+</option>
              <option value="18">18+</option>
            </select>
          </div>
        </div>
        <div>
          <Label htmlFor="desc">Descrição</Label>
          <Textarea id="desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={4} maxLength={2000} className="mt-1" />
        </div>
        <div>
          <Label htmlFor="apk">Arquivo APK *</Label>
          <Input id="apk" type="file" accept=".apk,application/vnd.android.package-archive"
            onChange={(e) => setApkFile(e.target.files?.[0] ?? null)} required className="mt-1" />
        </div>
        <div>
          <Label htmlFor="cover">Capa (imagem)</Label>
          <Input id="cover" type="file" accept="image/*"
            onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)} className="mt-1" />
        </div>
        {progress && <p className="text-sm text-muted-foreground">{progress}</p>}
        <Button type="submit" disabled={!!progress} className="w-full shadow-glow">Publicar jogo</Button>
      </form>

      {isOwner && (
        <section className="mt-8 rounded-2xl border border-primary/30 bg-card/50 p-6">
          <h2 className="text-xl font-semibold flex items-center gap-2"><Download className="h-5 w-5" /> Painel do owner</h2>
          <p className="text-sm text-muted-foreground mt-2">Exportação ZIP completa foi movida para uma página dedicada do owner.</p>
          <Button asChild className="mt-4"><Link to="/owner">Ir para painel do owner →</Link></Button>
        </section>
      )}

      {/* Gerenciar permissões — só owner */}
      {isOwner && (
        <section className="mt-8 rounded-2xl border border-border bg-card/50 p-6">
          <h2 className="text-xl font-semibold flex items-center gap-2"><Users className="h-5 w-5" /> Permissões</h2>
          <p className="text-xs text-muted-foreground mt-1">Apenas você (owner) vê esta seção. Usuários precisam já estar cadastrados.</p>
          <div className="flex gap-2 mt-4">
            <Input type="email" placeholder="email@exemplo.com" value={newAdminEmail}
              onChange={(e) => setNewAdminEmail(e.target.value)} />
            <Button onClick={handlePromote} disabled={!newAdminEmail} className="gap-1">
              <ShieldPlus className="h-4 w-4" /> Tornar admin
            </Button>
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
                    {ALL_ROLES.map((r) => {
                      const has = u.roles.includes(r);
                      const locked = u.email === OWNER_EMAIL && r === "admin";
                      return (
                        <label key={r} className={`flex items-center gap-1.5 text-xs ${locked ? "opacity-50" : "cursor-pointer"}`}>
                          <Checkbox
                            checked={has}
                            disabled={locked || !u.email}
                            onCheckedChange={() => u.email && handleToggleRole(u.email, r, has)}
                          />
                          {r}
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
            {usersQ.data?.length === 0 && (
              <p className="text-xs text-muted-foreground">Nenhum usuário com permissões atribuídas ainda.</p>
            )}
          </div>
        </section>
      )}


      {/* Lista de jogos */}
      <section className="mt-10">
        <h2 className="text-xl font-semibold mb-4">Jogos publicados</h2>
        <div className="space-y-2">
          {(gamesQ.data as GameRow[] | undefined)?.map((g) => (
            <div key={g.id} className="flex items-center justify-between rounded-lg border border-border bg-card/50 p-3 gap-2">
              <div className="min-w-0 flex-1">
                <p className="font-medium truncate flex items-center gap-2">
                  {g.featured && <Star className="h-3.5 w-3.5 text-primary fill-primary" />}
                  {g.title}
                </p>
                <p className="text-xs text-muted-foreground truncate">/{g.slug}</p>
              </div>
              <div className="flex items-center">
                <Button variant="ghost" size="sm" onClick={() => handleFeature(g)} title={g.featured ? "Remover destaque" : "Destacar"}>
                  {g.featured ? <StarOff className="h-4 w-4" /> : <Star className="h-4 w-4" />}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => openEdit(g)} title="Editar">
                  <Edit className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => handleDelete(g.id)} className="text-destructive" title="Excluir">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
          {gamesQ.data?.length === 0 && <p className="text-sm text-muted-foreground">Nenhum jogo ainda.</p>}
        </div>
      </section>

      {/* Edit dialog */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Editar jogo</DialogTitle></DialogHeader>
          <Tabs defaultValue="info">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="info">Informações</TabsTrigger>
              <TabsTrigger value="changelog">Changelog</TabsTrigger>
            </TabsList>
            <TabsContent value="info" className="space-y-3 mt-3">
              <div>
                <Label>Título</Label>
                <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="mt-1" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Versão</Label>
                  <Input value={editVersion} onChange={(e) => setEditVersion(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>Package</Label>
                  <Input value={editPkg} onChange={(e) => setEditPkg(e.target.value)} className="mt-1" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Gênero</Label>
                  <Input value={editGenre} onChange={(e) => setEditGenre(e.target.value)} maxLength={40} className="mt-1" />
                </div>
                <div>
                  <Label>Classificação</Label>
                  <select value={editAge} onChange={(e) => setEditAge(e.target.value as typeof editAge)}
                    className="mt-1 w-full h-9 rounded-md border border-input bg-background px-3 text-sm">
                    <option value="">—</option>
                    <option value="L">Livre</option>
                    <option value="10">10+</option>
                    <option value="12">12+</option>
                    <option value="14">14+</option>
                    <option value="16">16+</option>
                    <option value="18">18+</option>
                  </select>
                </div>
              </div>
              <div>
                <Label>Descrição</Label>
                <Textarea value={editDesc} onChange={(e) => setEditDesc(e.target.value)} rows={4} className="mt-1" />
              </div>
              <div>
                <Label>Substituir capa (opcional)</Label>
                <Input type="file" accept="image/*" onChange={(e) => setEditCover(e.target.files?.[0] ?? null)} className="mt-1" />
              </div>
              <div>
                <Label>Substituir APK (opcional)</Label>
                <Input type="file" accept=".apk" onChange={(e) => setEditApk(e.target.files?.[0] ?? null)} className="mt-1" />
              </div>
              {progress && <p className="text-sm text-muted-foreground">{progress}</p>}
            </TabsContent>
            <TabsContent value="changelog" className="mt-3">
              {editing && <ChangelogEditor gameId={editing.id} />}
            </TabsContent>
          </Tabs>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button onClick={handleSaveEdit} disabled={!!progress}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
