import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  checkIsAdmin,
  createUploadUrls,
  saveGame,
  listGames,
  deleteGame,
} from "@/lib/games.functions";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Trash2, Upload } from "lucide-react";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Admin — ApkArcade" },
      { name: "description", content: "Painel restrito de administração do ApkArcade para envio, edição e gerenciamento dos APKs do catálogo privado." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Admin — ApkArcade" },
      { property: "og:description", content: "Painel restrito de administração do ApkArcade para envio, edição e gerenciamento dos APKs do catálogo privado." },
      { property: "og:url", content: "/admin" },
    ],
    links: [{ rel: "canonical", href: "/admin" }],
  }),
  component: AdminPage,
});

function AdminPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const checkFn = useServerFn(checkIsAdmin);
  const createUrlsFn = useServerFn(createUploadUrls);
  const saveFn = useServerFn(saveGame);
  const listFn = useServerFn(listGames);
  const deleteFn = useServerFn(deleteGame);
  const qc = useQueryClient();

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/login" });
  }, [user, loading, navigate]);

  const adminQ = useQuery({
    queryKey: ["isAdmin", user?.id],
    queryFn: () => checkFn(),
    enabled: !!user,
  });

  const gamesQ = useQuery({ queryKey: ["games"], queryFn: () => listFn() });

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [version, setVersion] = useState("");
  const [packageName, setPackageName] = useState("");
  const [apkFile, setApkFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<string | null>(null);

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!apkFile || !title) return;
    try {
      setProgress("Preparando upload...");
      const urls = await createUrlsFn({
        data: {
          title,
          apkFileName: apkFile.name,
          coverFileName: coverFile?.name,
        },
      });

      setProgress(`Enviando APK (${(apkFile.size / 1024 / 1024).toFixed(1)} MB)...`);
      const apkUp = await supabase.storage
        .from("apks")
        .uploadToSignedUrl(urls.apk.path, urls.apk.token, apkFile, {
          contentType: "application/vnd.android.package-archive",
        });
      if (apkUp.error) throw apkUp.error;

      let coverPath: string | undefined;
      if (coverFile && urls.cover) {
        setProgress("Enviando capa...");
        const c = await supabase.storage
          .from("covers")
          .uploadToSignedUrl(urls.cover.path, urls.cover.token, coverFile, {
            contentType: coverFile.type,
          });
        if (c.error) throw c.error;
        coverPath = urls.cover.path;
      }

      setProgress("Salvando...");
      await saveFn({
        data: {
          slug: urls.slug,
          title,
          description: description || undefined,
          version: version || undefined,
          packageName: packageName || undefined,
          sizeBytes: apkFile.size,
          apkPath: urls.apk.path,
          coverPath,
        },
      });

      toast.success("Jogo publicado!");
      setTitle(""); setDescription(""); setVersion(""); setPackageName("");
      setApkFile(null); setCoverFile(null);
      qc.invalidateQueries({ queryKey: ["games"] });
      gamesQ.refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha no upload");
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
      gamesQ.refetch();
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
        <Link to="/" className="text-sm text-muted-foreground hover:text-foreground mt-4 inline-block">
          Voltar
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-bold">Painel admin</h1>
        <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
          ← Site
        </Link>
      </div>

      <form
        onSubmit={handleUpload}
        className="rounded-2xl border border-border bg-card-gradient p-6 shadow-card space-y-4"
      >
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Upload className="h-5 w-5" /> Novo jogo
        </h2>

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

        <div>
          <Label htmlFor="desc">Descrição</Label>
          <Textarea id="desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={4} maxLength={2000} className="mt-1" />
        </div>

        <div>
          <Label htmlFor="apk">Arquivo APK *</Label>
          <Input
            id="apk"
            type="file"
            accept=".apk,application/vnd.android.package-archive"
            onChange={(e) => setApkFile(e.target.files?.[0] ?? null)}
            required
            className="mt-1"
          />
        </div>

        <div>
          <Label htmlFor="cover">Capa (imagem)</Label>
          <Input
            id="cover"
            type="file"
            accept="image/*"
            onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)}
            className="mt-1"
          />
        </div>

        {progress && <p className="text-sm text-muted-foreground">{progress}</p>}

        <Button type="submit" disabled={!!progress} className="w-full shadow-glow">
          Publicar jogo
        </Button>
      </form>

      <section className="mt-10">
        <h2 className="text-xl font-semibold mb-4">Jogos publicados</h2>
        <div className="space-y-2">
          {gamesQ.data?.map((g) => (
            <div
              key={g.id}
              className="flex items-center justify-between rounded-lg border border-border bg-card/50 p-3"
            >
              <div>
                <p className="font-medium">{g.title}</p>
                <p className="text-xs text-muted-foreground">/{g.slug}</p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleDelete(g.id)}
                className="text-destructive hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          {gamesQ.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">Nenhum jogo ainda.</p>
          )}
        </div>
      </section>
    </div>
  );
}
