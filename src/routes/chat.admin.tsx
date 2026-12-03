import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { listMessages, sendMessage } from "@/lib/social.functions";
import { checkIsAdmin } from "@/lib/games.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ArrowLeft, Send, Shield } from "lucide-react";
import { toast } from "sonner";

const ADMIN_ROOM_ID = "00000000-0000-0000-0000-000000000001";

export const Route = createFileRoute("/chat/admin")({
  head: () => ({
    meta: [
      { title: "Sala dos Admins — Carnoblox Store" },
      { name: "description", content: "Conversa interna da equipe da Carnoblox Store." },
      { property: "og:title", content: "Sala dos Admins — Carnoblox Store" },
      { property: "og:description", content: "Conversa interna da equipe da loja." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminChatPage,
});

function timeShort(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function AdminChatPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const checkFn = useServerFn(checkIsAdmin);
  const msgsFn = useServerFn(listMessages);
  const sendFn = useServerFn(sendMessage);
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (!loading && !user) navigate({ to: "/login" }); }, [user, loading, navigate]);

  const rolesQ = useQuery({ queryKey: ["roles", user?.id], queryFn: () => checkFn(), enabled: !!user });
  const allowed = !!rolesQ.data && (rolesQ.data.isAdmin || rolesQ.data.isModerator);

  const msgsQ = useQuery({
    queryKey: ["msgs", ADMIN_ROOM_ID],
    queryFn: () => msgsFn({ data: { conversationId: ADMIN_ROOM_ID } }),
    enabled: allowed,
    refetchInterval: 5000,
  });

  useEffect(() => {
    if (!allowed) return;
    const ch = supabase
      .channel(`conv:${ADMIN_ROOM_ID}`)
      .on("postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${ADMIN_ROOM_ID}` },
        () => qc.invalidateQueries({ queryKey: ["msgs", ADMIN_ROOM_ID] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [allowed, qc]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgsQ.data]);

  const onSend = async () => {
    if (!input.trim()) return;
    const content = input.trim();
    setInput("");
    try {
      await sendFn({ data: { conversationId: ADMIN_ROOM_ID, content } });
      qc.invalidateQueries({ queryKey: ["msgs", ADMIN_ROOM_ID] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
      setInput(content);
    }
  };

  if (loading || rolesQ.isLoading) return <div className="p-12 text-center text-muted-foreground">Carregando…</div>;
  if (!allowed) {
    return (
      <div className="p-12 text-center">
        <Shield className="h-10 w-10 mx-auto text-destructive mb-3" />
        <p className="text-destructive">Sala restrita a admins e moderadores.</p>
        <Link to="/chat" className="text-sm text-primary mt-4 inline-block">← Ir para mensagens</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-3 sm:px-6 py-4 h-[calc(100vh-3.5rem)] flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <Link to="/chat" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Mensagens
        </Link>
        <h1 className="text-lg font-semibold flex items-center gap-2">
          <Shield className="h-5 w-5 text-primary" /> Sala dos Admins
        </h1>
        <span className="w-16" />
      </div>

      <section className="flex-1 flex flex-col border border-primary/30 rounded-2xl bg-card/40 min-h-0 shadow-card">
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {msgsQ.data?.length === 0 && <p className="text-center text-xs text-muted-foreground py-8">Sem mensagens.</p>}
          {msgsQ.data?.map((m, i) => {
            const mine = m.sender_id === user!.id;
            const prev = i > 0 ? msgsQ.data![i - 1] : null;
            const grouped = prev && prev.sender_id === m.sender_id;
            return (
              <div key={m.id} className={`flex gap-2 items-end ${mine ? "justify-end" : ""} ${grouped ? "mt-0.5" : "mt-3"}`}>
                {!mine && (
                  <div className="w-7 flex-shrink-0">
                    {!grouped && (
                      <Avatar className="h-7 w-7">
                        {m.sender?.avatar_url && <AvatarImage src={m.sender.avatar_url} />}
                        <AvatarFallback className="text-[10px]">{(m.sender?.display_name ?? "?").slice(0, 2).toUpperCase()}</AvatarFallback>
                      </Avatar>
                    )}
                  </div>
                )}
                <div className={`max-w-[78%] px-3.5 py-2 text-sm shadow-sm ${
                  mine
                    ? "bg-gradient-to-br from-primary to-primary/80 text-primary-foreground rounded-2xl rounded-br-md"
                    : "bg-secondary rounded-2xl rounded-bl-md"
                }`}>
                  {!mine && !grouped && (
                    <p className="text-[10px] opacity-70 mb-0.5 font-semibold">{m.sender?.display_name ?? "@" + (m.sender?.handle ?? "?")}</p>
                  )}
                  <p className="whitespace-pre-wrap break-words leading-relaxed">{m.content}</p>
                  <p className={`text-[10px] mt-0.5 text-right ${mine ? "text-primary-foreground/70" : "text-muted-foreground"}`}>{timeShort(m.created_at)}</p>
                </div>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>
        <footer className="border-t border-border/60 p-3 flex gap-2 bg-card/30">
          <Input value={input} onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onSend(); } }}
            placeholder="Mensagem para a equipe…" maxLength={4000} className="rounded-full" />
          <Button onClick={onSend} disabled={!input.trim()} size="icon" className="rounded-full shadow-glow">
            <Send className="h-4 w-4" />
          </Button>
        </footer>
      </section>
    </div>
  );
}
