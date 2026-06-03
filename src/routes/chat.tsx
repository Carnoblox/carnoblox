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
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { ArrowLeft, Send, Shield, MessageSquarePlus, Search, AtSign } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/chat")({
  head: () => ({
    meta: [
      { title: "Chat — Carnoblox Games" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ChatPage,
});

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
  const listEndRef = useRef<HTMLDivElement>(null);

  // auto-select first conv
  useEffect(() => {
    if (!activeId && convsQ.data?.length) setActiveId(convsQ.data[0].id);
  }, [convsQ.data, activeId]);

  const msgsQ = useQuery({
    queryKey: ["msgs", activeId],
    queryFn: () => msgsFn({ data: { conversationId: activeId! } }),
    enabled: !!activeId,
    refetchInterval: 5000,
  });

  // realtime subscribe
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
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
    }
  };

  if (loading || !user) return <div className="p-12 text-center text-muted-foreground">Carregando…</div>;

  const active = convsQ.data?.find((c) => c.id === activeId);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 h-[calc(100vh-4rem)] flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Voltar
        </Link>
        <h1 className="text-xl font-bold">Chat</h1>
        <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
          <DialogTrigger asChild>
            <Button size="sm" variant="outline" className="gap-1"><MessageSquarePlus className="h-4 w-4" /> Nova</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Iniciar conversa</DialogTitle></DialogHeader>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input value={searchQ} onChange={(e) => setSearchQ(e.target.value)} placeholder="@ ou nome" className="pl-9" autoFocus />
            </div>
            <div className="max-h-64 overflow-y-auto space-y-1">
              {(searchResultsQ.data ?? []).map((p) => (
                <button key={p.user_id} onClick={() => p.handle && onStartDM(p.handle)} className="w-full flex items-center gap-3 p-2 rounded hover:bg-secondary text-left">
                  <Avatar className="h-8 w-8">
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
            <p className="text-xs text-muted-foreground">⚠️ Só é possível conversar com pessoas com até 3 anos de diferença. Configure sua data de nascimento no perfil.</p>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-4 flex-1 min-h-0">
        {/* Sidebar */}
        <aside className="border border-border rounded-xl bg-card/40 overflow-y-auto">
          {convsQ.data?.length === 0 && (
            <p className="p-4 text-xs text-muted-foreground">Sem conversas. Use "Nova" para começar.</p>
          )}
          {convsQ.data?.map((c) => (
            <button
              key={c.id}
              onClick={() => setActiveId(c.id)}
              className={`w-full text-left p-3 border-b border-border hover:bg-secondary/50 ${activeId === c.id ? "bg-secondary" : ""}`}
            >
              {c.kind === "admin_room" ? (
                <span className="flex items-center gap-2 text-sm font-medium">
                  <Shield className="h-4 w-4 text-primary" /> Sala dos Admins
                </span>
              ) : (
                <div className="flex items-center gap-2">
                  <Avatar className="h-8 w-8">
                    {c.peer?.avatar_url && <AvatarImage src={c.peer.avatar_url} />}
                    <AvatarFallback className="text-xs">{(c.peer?.display_name ?? c.peer?.handle ?? "?").slice(0, 2).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{c.peer?.display_name ?? "@" + (c.peer?.handle ?? "?")}</p>
                    {c.peer?.handle && <p className="text-xs text-muted-foreground truncate">@{c.peer.handle}</p>}
                  </div>
                </div>
              )}
            </button>
          ))}
        </aside>

        {/* Messages */}
        <section className="border border-border rounded-xl bg-card/40 flex flex-col min-h-0">
          {!active ? (
            <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">Selecione uma conversa</div>
          ) : (
            <>
              <header className="border-b border-border p-3 flex items-center gap-2">
                {active.kind === "admin_room" ? (
                  <Badge variant="default" className="gap-1"><Shield className="h-3 w-3" /> Admins</Badge>
                ) : (
                  <Link to="/u/$handle" params={{ handle: active.peer?.handle ?? "" }} className="text-sm font-medium hover:text-primary flex items-center gap-1">
                    <AtSign className="h-3 w-3" />{active.peer?.handle}
                  </Link>
                )}
              </header>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {msgsQ.data?.map((m) => {
                  const mine = m.sender_id === user.id;
                  return (
                    <div key={m.id} className={`flex gap-2 ${mine ? "justify-end" : ""}`}>
                      {!mine && (
                        <Avatar className="h-7 w-7 flex-shrink-0">
                          {m.sender?.avatar_url && <AvatarImage src={m.sender.avatar_url} />}
                          <AvatarFallback className="text-[10px]">{(m.sender?.display_name ?? "?").slice(0, 2).toUpperCase()}</AvatarFallback>
                        </Avatar>
                      )}
                      <div className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${mine ? "bg-primary text-primary-foreground" : "bg-secondary"}`}>
                        {!mine && (
                          <p className="text-[10px] opacity-70 mb-0.5">{m.sender?.display_name ?? "@" + (m.sender?.handle ?? "?")}</p>
                        )}
                        <p className="whitespace-pre-wrap break-words">{m.content}</p>
                      </div>
                    </div>
                  );
                })}
                <div ref={listEndRef} />
              </div>
              <footer className="border-t border-border p-3 flex gap-2">
                <Input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onSend(); } }}
                  placeholder="Mensagem..."
                  maxLength={4000}
                />
                <Button onClick={onSend} disabled={!input.trim()}><Send className="h-4 w-4" /></Button>
              </footer>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
