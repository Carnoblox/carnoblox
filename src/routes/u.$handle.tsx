import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { getPublicProfile, startDM } from "@/lib/social.functions";
import { useAuth } from "@/hooks/use-auth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ArrowLeft, MessageSquare, AtSign } from "lucide-react";
import { toast } from "sonner";

const opts = (handle: string) => queryOptions({
  queryKey: ["pubProfile", handle],
  queryFn: () => getPublicProfile({ data: { handle } }),
});

export const Route = createFileRoute("/u/$handle")({
  loader: async ({ context, params }) => {
    const p = await context.queryClient.ensureQueryData(opts(params.handle));
    if (!p) throw notFound();
    return p;
  },
  head: ({ loaderData, params }) => ({
    meta: loaderData
      ? [
          { title: `@${loaderData.handle} — Carnoblox Store` },
          { name: "description", content: loaderData.bio?.slice(0, 155) ?? `Perfil de @${loaderData.handle} no Carnoblox Store.` },
          { property: "og:title", content: `@${loaderData.handle} — Carnoblox Store` },
          { property: "og:description", content: loaderData.bio?.slice(0, 155) ?? `Perfil de @${loaderData.handle} na Carnoblox Store.` },
          { property: "og:type", content: "profile" },
          { name: "twitter:card", content: "summary" },
          ...(loaderData.avatar_url ? [
            { property: "og:image", content: loaderData.avatar_url },
            { name: "twitter:image", content: loaderData.avatar_url },
          ] : []),
        ]
      : [],
    links: [{ rel: "canonical", href: `/u/${params.handle}` }],
  }),
  component: PublicProfile,
  notFoundComponent: () => <div className="p-12 text-center text-muted-foreground">Perfil não encontrado.</div>,
  errorComponent: ({ error }) => <div className="p-8 text-destructive">Erro: {error instanceof Error ? error.message : "Erro desconhecido"}</div>,
});

function PublicProfile() {
  const { handle } = Route.useParams();
  const fn = useServerFn(getPublicProfile);
  const startFn = useServerFn(startDM);
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: p } = useSuspenseQuery({ ...opts(handle), queryFn: () => fn({ data: { handle } }) });
  if (!p) return null;

  const initials = (p.display_name ?? p.handle ?? "?").slice(0, 2).toUpperCase();

  const onMessage = async () => {
    if (!user) { navigate({ to: "/login" }); return; }
    try {
      await startFn({ data: { handle: p.handle! } });
      navigate({ to: "/chat" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6">
        <ArrowLeft className="h-4 w-4" /> Voltar
      </Link>
      <div className="rounded-2xl border border-border bg-card-gradient p-6 shadow-card">
        <div className="flex items-center gap-4">
          <Avatar className="h-20 w-20 border-2 border-primary/40 shadow-glow">
            {p.avatar_url && <AvatarImage src={p.avatar_url} alt={p.handle ?? ""} />}
            <AvatarFallback className="bg-primary/20 text-primary font-bold text-2xl">{initials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold truncate">{p.display_name ?? `@${p.handle}`}</h1>
            <p className="text-sm text-muted-foreground flex items-center gap-1"><AtSign className="h-3 w-3" />{p.handle}</p>
            {p.age !== null && <p className="text-xs text-muted-foreground mt-1">{p.age} anos</p>}
          </div>
        </div>
        {p.bio && <p className="mt-6 text-foreground/80 whitespace-pre-line">{p.bio}</p>}

        {user && user.id !== p.user_id && (
          <Button onClick={onMessage} className="mt-6 gap-2"><MessageSquare className="h-4 w-4" /> Enviar mensagem</Button>
        )}
        {!p.has_birth_date && user && user.id !== p.user_id && (
          <p className="text-xs text-muted-foreground mt-2">⚠️ Este usuário não informou a idade — chat indisponível.</p>
        )}
      </div>
    </div>
  );
}
