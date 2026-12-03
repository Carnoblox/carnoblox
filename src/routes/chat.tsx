import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import {
  listMyConversations, listMessages, sendMessage, startDM, searchProfiles,
} from "@/lib/social.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";
import { ArrowLeft, Send, MessageSquarePlus, Search, AtSign, MessageCircle } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/chat")({
  head: () => ({
    meta: [
      { title: "Mensagens — Carnoblox Store" },
      { name: "description", content: "Conversas privadas entre usuários da Carnoblox Store." },
      { property: "og:title", content: "Mensagens — Carnoblox Store" },
      { property: "og:description", content: "Conversas privadas entre usuários da loja." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ChatPage,
});

function timeShort(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function ChatPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/login" });
  }, [user, loading, navigate]);

  const convsFn = useServerFn(listMyConversations);
  const msgsFn = useServerFn(listMessages);
  const sendFn = useServerFn(sendMessage);
  const startFn = useServerFn(startDM);
  const searchFn = useServerFn(searchProfiles);

  const convsQ = useQuery({
    queryKey: ["myConvs", user?.id],
    queryFn: () => convsFn(),
    enabled: !!user,
  });

  const [activeId, setActiveId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [showSidebarMobile, setShowSidebarMobile] = useState(true);
  const listEndRef = useRef<HTMLDivElement>(null);

  // filter out admin room (it has its own page now)
  const dms = (convsQ.data ?? []).filter((c) => c.kind !== "admin_room");

  useEffect(() => {
    if (!activeId && dms.length) setActiveId(dms[0].id);
  }, [dms, activeId]);

  const msgsQ = useQuery({
    queryKey: ["msgs", activeId],
    queryFn: () => msgsFn({ data: { conversationId: activeId! } }),
    enabled: !!activeId,
    refetchInterval: 5000,
  });

  useEffect(() => {
    if (!activeId) return;
    const channel = supabase
      .channel(`conv:${activeId}`)
      .on("postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${activeId}` },
        () => qc.invalidateQueries({ queryKey: ["msgs", activeId] }),
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [activeId, qc]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgsQ.data]);

  const searchResultsQ = useQuery({
    queryKey: ["searchProfiles", searchQ],
    queryFn: () => searchFn({ data: { q: searchQ } }),
    enabled: searchQ.length >= 2 && searchOpen,
  });

  const onSend = async () => {
    if (!activeId || !input.trim()) return;
    const content = input.trim();
    setInput("");
    try {
      await sendFn({ data: { conversationId: activeId, content } });
      qc.invalidateQueries({ queryKey: ["msgs", activeId] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
      setInput(content);
    }
  };

  const onStartDM = async (handle: string) => {
    try {
      const r = await startFn({ data: { handle } });
      await qc.invalidateQueries({ queryKey: ["myConvs"] });
      setActiveId(r.conversationId);
      setSearchOpen(false);
      setSearchQ("");
      setShowSidebarMobile(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
    }
  };

  if (loading || !user) return <div className="p-12 text-center text-muted-foreground">Carregando…</div>;

  const active = dms.find((c) => c.id === activeId);

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 py-4 h-[calc(100vh-3.5rem)] flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Voltar
        </Link>
        <h1 className="text-lg font-semibold flex items-center gap-2">
          <MessageCircle className="h-5 w-5 text-primary" /> Mensagens
        </h1>
        <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="gap-1 shadow-glow">
              <MessageSquarePlus className="h-4 w-4" /> <span className="hidden sm:inline">Nova</span>
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Iniciar conversa</DialogTitle>
              <DialogDescription>
                Só é possível conversar com pessoas com até 3 anos de diferença.
              </DialogDescription>
            </DialogHeader>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input value={searchQ} onChange={(e) => setSearchQ(e.target.value)} placeholder="@ ou nome" className="pl-9" autoFocus />
            </div>
            <div className="max-h-64 overflow-y-auto space-y-1">
              {(searchResultsQ.data ?? []).map((p) => (
                <button key={p.user_id} onClick={() => p.handle && onStartDM(p.handle)} className="w-full flex items-center gap-3 p-2 rounded hover:bg-secondary text-left">
                  <Avatar className="h-9 w-9">
                    {p.avatar_url && <AvatarImage src={p.avatar_url} />}
                    <AvatarFallback className="text-xs">{(p.display_name ?? p.handle ?? "?").slice(0, 2).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{p.display_name ?? p.handle}</p>
                    <p className="text-xs text-muted-foreground truncate">@{p.handle}</p>
                  </div>
                </button>
              ))}
              {searchQ.length >= 2 && searchResultsQ.data?.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-4">Ninguém encontrado.</p>
              )}
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[300px_1fr] gap-3 flex-1 min-h-0">
        {/* Sidebar */}
        <aside className={`${showSidebarMobile || !activeId ? "block" : "hidden"} md:block border border-border rounded-2xl bg-card/40 overflow-y-auto`}>
          {dms.length === 0 ? (
            <div className="p-6 text-center">
              <MessageSquarePlus className="h-10 w-10 mx-auto text-muted-foreground/40 mb-2" />
              <p className="text-sm text-muted-foreground">Sem conversas ainda.</p>
              <Button size="sm" className="mt-3" onClick={() => setSearchOpen(true)}>Iniciar conversa</Button>
            </div>
          ) : dms.map((c) => (
            <button
              key={c.id}
              onClick={() => { setActiveId(c.id); setShowSidebarMobile(false); }}
              className={`w-full text-left p-3 border-b border-border/50 hover:bg-secondary/40 transition flex items-center gap-3 ${activeId === c.id ? "bg-secondary/60" : ""}`}
            >
              <Avatar className="h-11 w-11">
                {c.peer?.avatar_url && <AvatarImage src={c.peer.avatar_url} />}
                <AvatarFallback className="text-xs bg-primary/20 text-primary">{(c.peer?.display_name ?? c.peer?.handle ?? "?").slice(0, 2).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold truncate">{c.peer?.display_name ?? "@" + (c.peer?.handle ?? "?")}</p>
                {c.peer?.handle && <p className="text-xs text-muted-foreground truncate">@{c.peer.handle}</p>}
              </div>
            </button>
          ))}
        </aside>

        {/* Messages */}
        <section className={`${!showSidebarMobile || !!activeId ? "flex" : "hidden"} md:flex border border-border rounded-2xl bg-card/40 flex-col min-h-0`}>
          {!active ? (
            <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground text-sm gap-2">
              <MessageCircle className="h-12 w-12 opacity-30" />
              <p>Selecione uma conversa</p>
            </div>
          ) : (
            <>
              <header className="border-b border-border/60 p-3 flex items-center gap-3">
                <button className="md:hidden" onClick={() => setShowSidebarMobile(true)} aria-label="Voltar">
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <Avatar className="h-9 w-9">
                  {active.peer?.avatar_url && <AvatarImage src={active.peer.avatar_url} />}
                  <AvatarFallback className="text-[10px]">{(active.peer?.display_name ?? active.peer?.handle ?? "?").slice(0, 2).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">{active.peer?.display_name ?? "@" + (active.peer?.handle ?? "?")}</p>
                  {active.peer?.handle && (
                    <Link to="/u/$handle" params={{ handle: active.peer.handle }}
                      className="text-xs text-primary hover:underline flex items-center gap-0.5">
                      <AtSign className="h-3 w-3" />{active.peer.handle}
                    </Link>
                  )}
                </div>
              </header>
              <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-gradient-to-b from-transparent to-card/30">
                {msgsQ.data?.length === 0 && (
                  <p className="text-center text-xs text-muted-foreground py-8">Diga oi 👋</p>
                )}
                {msgsQ.data?.map((m, i) => {
                  const mine = m.sender_id === user.id;
                  const prev = i > 0 ? msgsQ.data![i - 1] : null;
                  const sameSenderGrouped = prev && prev.sender_id === m.sender_id;
                  return (
                    <div key={m.id} className={`flex gap-2 items-end ${mine ? "justify-end" : ""} ${sameSenderGrouped ? "mt-0.5" : "mt-3"}`}>
                      {!mine && (
                        <div className="w-7 flex-shrink-0">
                          {!sameSenderGrouped && (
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
                          : "bg-secondary text-foreground rounded-2xl rounded-bl-md"
                      }`}>
                        <p className="whitespace-pre-wrap break-words leading-relaxed">{m.content}</p>
                        <p className={`text-[10px] mt-0.5 ${mine ? "text-primary-foreground/70" : "text-muted-foreground"} text-right`}>{timeShort(m.created_at)}</p>
                      </div>
                    </div>
                  );
                })}
                <div ref={listEndRef} />
              </div>
              <footer className="border-t border-border/60 p-3 flex gap-2 bg-card/30">
                <Input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onSend(); } }}
                  placeholder="Escreva uma mensagem…"
                  maxLength={4000}
                  className="rounded-full"
                />
                <Button onClick={onSend} disabled={!input.trim()} size="icon" className="rounded-full shadow-glow flex-shrink-0">
                  <Send className="h-4 w-4" />
                </Button>
              </footer>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
