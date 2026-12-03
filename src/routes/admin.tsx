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
} from "@/lib/games.functions";
import { listGenres } from "@/lib/currency.functions";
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
import { ChangelogEditor } from "@/components/changelog-section";
import { toast } from "sonner";
import { Trash2, Upload, Edit, Star, StarOff, Crown } from "lucide-react";

const OWNER_EMAIL = "samueldejesussouza524@gmail.com";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Admin — Carnoblox Store" },
      { name: "description", content: "Painel restrito de administração do Carnoblox Store." },
      { property: "og:title", content: "Admin — Carnoblox Store" },
      { property: "og:description", content: "Administração de apps e jogos da loja." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
    links: [{ rel: "canonical", href: "/admin" }],
  }),
  component: AdminPage,
});

type GameRow = {
  id: string; title: string; slug: string;
  description: string | null; version: string | null;
  size_bytes: number | null; cover_url: string | null;
  package_name: string | null; item_type: "app" | "game";
  featured: boolean; genre: string | null;
  age_rating: string | null; downloads_count: number;
};

const AGE_OPTS = ["", "L", "10", "12", "14", "16", "18"] as const;

function GenreSelect({ value, onChange, id, itemType }: { value: string; onChange: (v: string) => void; id?: string; itemType: "app" | "game" }) {
  const listFn = useServerFn(listGenres);
  const q = useQuery({ queryKey: ["genres"], queryFn: () => listFn() });
  const categories = q.data?.filter((genre) => genre.item_type === itemType) ?? [];
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)}
      className="mt-1 w-full h-9 rounded-md border border-input bg-background px-3 text-sm">
      <option value="">—</option>
      {categories.map((g) => <option key={g.id} value={g.name}>{g.name}</option>)}
    </select>
  );
}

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

  // upload form
  const [itemType, setItemType] = useState<"app" | "game">("game");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [version, setVersion] = useState("");
  const [packageName, setPackageName] = useState("");
  const [genre, setGenre] = useState("");
  const [ageRating, setAgeRating] = useState<typeof AGE_OPTS[number]>("");
  const [apkFile, setApkFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<string | null>(null);

  // edit dialog
  const [editing, setEditing] = useState<GameRow | null>(null);
  const [editItemType, setEditItemType] = useState<"app" | "game">("game");
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editVersion, setEditVersion] = useState("");
  const [editPkg, setEditPkg] = useState("");
  const [editGenre, setEditGenre] = useState("");
  const [editAge, setEditAge] = useState<typeof AGE_OPTS[number]>("");
  const [editCover, setEditCover] = useState<File | null>(null);
  const [editApk, setEditApk] = useState<File | null>(null);

  const openEdit = (g: GameRow) => {
    setEditing(g);
    setEditItemType(g.item_type);
    setEditTitle(g.title);
    setEditDesc(g.description ?? "");
    setEditVersion(g.version ?? "");
    setEditPkg(g.package_name ?? "");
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
          itemType,
        },
      });

      toast.success(itemType === "app" ? "App publicado!" : "Jogo publicado!");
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
          itemType: editItemType,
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
    if (!confirm("Excluir este item da loja?")) return;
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

  if (loading || adminQ.isLoading) {
    return <div className="p-12 text-center text-muted-foreground">Carregando...</div>;
  }
  if (!adminQ.data?.isAdmin && !adminQ.data?.isUploader) {
    return (
      <div className="p-12 text-center">
        <p className="text-destructive">Acesso restrito.</p>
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

      <form onSubmit={handleUpload} className="rounded-2xl border border-border bg-card-gradient p-6 shadow-card space-y-4">
        <h2 className="text-xl font-semibold flex items-center gap-2"><Upload className="h-5 w-5" /> Novo app ou jogo</h2>
        <div>
          <Label htmlFor="item-type">Tipo *</Label>
          <select id="item-type" value={itemType} onChange={(e) => { setItemType(e.target.value as "app" | "game"); setGenre(""); }} className="mt-1 w-full h-9 rounded-md border border-input bg-background px-3 text-sm">
            <option value="game">Jogo</option>
            <option value="app">App</option>
          </select>
        </div>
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
            <Label htmlFor="genre">{itemType === "app" ? "Categoria" : "Gênero"}</Label>
            <GenreSelect id="genre" value={genre} onChange={setGenre} itemType={itemType} />
            {isOwner && <Link to="/owner" className="text-[11px] text-primary hover:underline mt-1 inline-block">Gerenciar categorias →</Link>}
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
        <Button type="submit" disabled={!!progress} className="w-full shadow-glow">Publicar na loja</Button>
      </form>

      {isOwner && (
        <section className="mt-8 rounded-2xl border border-primary/30 bg-card/50 p-6">
          <h2 className="text-xl font-semibold flex items-center gap-2"><Crown className="h-5 w-5 text-primary" /> Painel do owner</h2>
          <p className="text-sm text-muted-foreground mt-2">Categorias, permissões, Blocktals e exportação ZIP estão no painel dedicado.</p>
          <Button asChild className="mt-4"><Link to="/owner">Ir para painel do owner →</Link></Button>
        </section>
      )}

      <section className="mt-10">
        <h2 className="text-xl font-semibold mb-4">Apps e jogos publicados</h2>
        <div className="space-y-2">
          {(gamesQ.data as GameRow[] | undefined)?.map((g) => (
            <div key={g.id} className="flex items-center justify-between rounded-lg border border-border bg-card/50 p-3 gap-2">
              <div className="min-w-0 flex-1">
                <p className="font-medium truncate flex items-center gap-2">
                  {g.featured && <Star className="h-3.5 w-3.5 text-primary fill-primary" />}
                  {g.title}
                  <span className="text-[10px] uppercase text-muted-foreground">{g.item_type === "app" ? "App" : "Jogo"}</span>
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
          {gamesQ.data?.length === 0 && <p className="text-sm text-muted-foreground">Nenhum app ou jogo ainda.</p>}
        </div>
      </section>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Editar app ou jogo</DialogTitle></DialogHeader>
          <Tabs defaultValue="info">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="info">Informações</TabsTrigger>
              <TabsTrigger value="changelog">Changelog</TabsTrigger>
            </TabsList>
            <TabsContent value="info" className="space-y-3 mt-3">
              <div>
                <Label>Tipo</Label>
                <select value={editItemType} onChange={(e) => { setEditItemType(e.target.value as "app" | "game"); setEditGenre(""); }} className="mt-1 w-full h-9 rounded-md border border-input bg-background px-3 text-sm">
                  <option value="game">Jogo</option>
                  <option value="app">App</option>
                </select>
              </div>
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
                  <Label>{editItemType === "app" ? "Categoria" : "Gênero"}</Label>
                  <GenreSelect value={editGenre} onChange={setEditGenre} itemType={editItemType} />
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
