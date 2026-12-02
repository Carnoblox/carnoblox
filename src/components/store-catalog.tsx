import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AppWindow, Download, Gamepad2, Search, Store } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { DOWNLOADS_CHANGED_EVENT, getDownloads, type DownloadEntry, type StoreItemType } from "@/lib/downloads";
import { isUpdateAvailable } from "@/lib/updates";

export type StoreCatalogItem = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  version: string | null;
  package_name: string | null;
  size_bytes: number | null;
  cover_url: string | null;
  featured: boolean;
  created_at: string;
  genre: string | null;
  age_rating: string | null;
  downloads_count: number;
  item_type: StoreItemType;
};

export function formatSize(bytes: number | null) {
  if (!bytes) return "—";
  const mb = bytes / (1024 * 1024);
  return mb < 1024 ? `${mb.toFixed(1)} MB` : `${(mb / 1024).toFixed(2)} GB`;
}

export function AgeChip({ rating }: { rating: string | null }) {
  if (!rating) return null;
  const color = rating === "L" ? "bg-green-600" : rating === "18" ? "bg-red-600"
    : Number(rating) >= 14 ? "bg-orange-600" : "bg-yellow-600";
  return <span className={`${color} text-white text-[10px] font-bold px-1.5 py-0.5 rounded`}>{rating === "L" ? "L" : `${rating}+`}</span>;
}

export function StoreCatalog({ items, mode }: { items: StoreCatalogItem[]; mode: "all" | StoreItemType }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [age, setAge] = useState("");
  const [sort, setSort] = useState("recent");
  const [downloads, setDownloads] = useState<DownloadEntry[]>([]);

  useEffect(() => {
    const refresh = () => setDownloads(getDownloads());
    refresh();
    window.addEventListener(DOWNLOADS_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(DOWNLOADS_CHANGED_EVENT, refresh);
  }, []);

  const baseItems = useMemo(
    () => items.filter((item) => mode === "all" || item.item_type === mode),
    [items, mode],
  );
  const categories = useMemo(
    () => [...new Set(baseItems.map((item) => item.genre).filter((value): value is string => !!value))].sort(),
    [baseItems],
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("pt-BR");
    const result = baseItems.filter((item) => {
      if (category && item.genre !== category) return false;
      if (age && item.age_rating !== age) return false;
      if (term && !`${item.title} ${item.description ?? ""}`.toLocaleLowerCase("pt-BR").includes(term)) return false;
      return true;
    });
    if (sort === "most-downloaded") result.sort((a, b) => b.downloads_count - a.downloads_count);
    if (sort === "least-downloaded") result.sort((a, b) => a.downloads_count - b.downloads_count);
    if (sort === "name") result.sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
    return result;
  }, [age, baseItems, category, query, sort]);

  const featured = filtered.filter((item) => item.featured);
  const rest = filtered.filter((item) => !item.featured);
  const title = mode === "app" ? "Apps para o seu Android" : mode === "game" ? "Jogos para o seu Android" : "Carnoblox Store";
  const subtitle = mode === "app"
    ? "Ferramentas, comunicação, produtividade e muito mais em APK."
    : mode === "game"
      ? "Descubra, baixe e atualize jogos sem desinstalar a versão anterior."
      : "Apps e jogos em um só lugar. Baixe, instale e escolha como quer atualizar.";

  const renderGrid = (list: StoreCatalogItem[]) => (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
      {list.map((item) => {
        const local = downloads.find((entry) => entry.slug === item.slug);
        const update = local && isUpdateAvailable(local.version, item.version);
        return (
          <Link
            key={item.id}
            to="/game/$slug"
            params={{ slug: item.slug }}
            className="group rounded-xl overflow-hidden border border-border bg-card-gradient shadow-card hover:shadow-glow hover:border-primary/60 transition-all"
          >
            <div className="aspect-square bg-secondary/50 overflow-hidden relative">
              {item.cover_url ? (
                <img src={item.cover_url} alt={`Capa de ${item.title}`} className="w-full h-full object-cover group-hover:scale-105 transition-transform" loading="lazy" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-primary/40">
                  {item.item_type === "app" ? <AppWindow className="h-16 w-16" /> : <Gamepad2 className="h-16 w-16" />}
                </div>
              )}
              <div className="absolute top-1.5 right-1.5"><AgeChip rating={item.age_rating} /></div>
              {update && <Badge className="absolute bottom-2 left-2">Atualização disponível</Badge>}
            </div>
            <div className="p-3">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold truncate">{item.title}</h3>
              </div>
              <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                <Download className="h-3 w-3" /> {formatSize(item.size_bytes)}
                <span className="truncate">· {item.genre ?? (item.item_type === "app" ? "App" : "Jogo")}</span>
              </p>
            </div>
          </Link>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen">
      <section className="bg-hero border-b border-border">
        <div className={`mx-auto max-w-6xl px-6 text-center ${mode === "all" ? "py-20" : "py-14"}`}>
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card/50 px-4 py-1.5 text-xs uppercase tracking-widest text-muted-foreground">
            {mode === "game" ? <Gamepad2 className="h-3.5 w-3.5" /> : mode === "app" ? <AppWindow className="h-3.5 w-3.5" /> : <Store className="h-3.5 w-3.5" />}
            {mode === "game" ? "Jogos" : mode === "app" ? "Apps" : "Sua loja Android"}
          </div>
          <h1 className={`mt-6 font-bold tracking-tight text-glow ${mode === "all" ? "text-5xl md:text-7xl" : "text-4xl md:text-6xl"}`}>{title}</h1>
          <p className="mt-4 text-lg text-muted-foreground max-w-2xl mx-auto">{subtitle}</p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-12">
        <div className="mb-8 grid gap-3 md:grid-cols-[minmax(220px,1fr)_auto_auto_auto]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={mode === "game" ? "Buscar jogos..." : mode === "app" ? "Buscar apps..." : "Buscar apps e jogos..."} className="pl-9 h-11 bg-card/40" aria-label="Buscar no catálogo" />
          </div>
          <select value={category} onChange={(event) => setCategory(event.target.value)} className="h-11 px-3 rounded-md border border-input bg-card/40 text-sm" aria-label="Filtrar por categoria">
            <option value="">Todas as categorias</option>
            {categories.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          <select value={age} onChange={(event) => setAge(event.target.value)} className="h-11 px-3 rounded-md border border-input bg-card/40 text-sm" aria-label="Filtrar por classificação etária">
            <option value="">Todas as idades</option>
            {["L", "10", "12", "14", "16", "18"].map((value) => <option key={value} value={value}>{value === "L" ? "Livre" : `${value}+`}</option>)}
          </select>
          <select value={sort} onChange={(event) => setSort(event.target.value)} className="h-11 px-3 rounded-md border border-input bg-card/40 text-sm" aria-label="Ordenar catálogo">
            <option value="recent">Mais recentes</option>
            <option value="most-downloaded">Mais downloads</option>
            <option value="least-downloaded">Menos downloads</option>
            <option value="name">Nome A–Z</option>
          </select>
        </div>

        {baseItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card/30 p-16 text-center text-muted-foreground">
            {mode === "app" ? "Nenhum app publicado ainda." : mode === "game" ? "Nenhum jogo publicado ainda." : "Nenhum app ou jogo publicado ainda."}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card/30 p-12 text-center text-muted-foreground">Nada encontrado com esses filtros.</div>
        ) : (
          <>
            {featured.length > 0 && (
              <>
                <h2 className="text-2xl font-semibold mb-6 flex items-center gap-2"><span className="text-glow">★</span> Em destaque</h2>
                {renderGrid(featured)}
                <h2 className="text-2xl font-semibold mt-12 mb-6">Biblioteca</h2>
              </>
            )}
            {featured.length === 0 && <h2 className="text-2xl font-semibold mb-6">Biblioteca</h2>}
            {renderGrid(rest.length > 0 || featured.length === 0 ? rest : rest)}
          </>
        )}
      </section>
    </div>
  );
}
