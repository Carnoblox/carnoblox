import { useEffect, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Menu, User, Settings, Download, Info, LogIn, LogOut, Shield, Moon, Sun,
  Trash2, Sparkles, ChevronRight, UserCircle2, Upload, MessageSquare, LifeBuoy, Crown,
  Library, RefreshCw,
} from "lucide-react";
import { BlocktalIcon } from "@/components/blocktal-icon";
import { BuyDialog } from "@/components/blocktal-badge";
import { useServerFn as _useServerFnAlias } from "@tanstack/react-start";
import { getMyBalance } from "@/lib/currency.functions";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Switch } from "@/components/ui/switch";

import { Badge } from "@/components/ui/badge";
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from "@/components/ui/accordion";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/hooks/use-auth";
import { useTheme } from "@/components/theme-provider";
import { supabase } from "@/integrations/supabase/client";
import { checkIsAdmin, getMyProfile } from "@/lib/games.functions";
import { getDownloads, clearDownloads, type DownloadEntry } from "@/lib/downloads";
import { getUpdatePreference, setUpdatePreference, UPDATE_PREFERENCE_EVENT, type UpdatePreference } from "@/lib/updates";

const APP_VERSION = "2.0.0";

export function AppDrawer() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [downloads, setDownloads] = useState<DownloadEntry[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [updatePreference, setUpdatePreferenceState] = useState<UpdatePreference>("manual");

  const checkFn = useServerFn(checkIsAdmin);
  const profileFn = useServerFn(getMyProfile);

  const adminQ = useQuery({
    queryKey: ["roles", user?.id],
    queryFn: () => checkFn(),
    enabled: !!user,
  });
  const profileQ = useQuery({
    queryKey: ["myProfile", user?.id],
    queryFn: () => profileFn(),
    enabled: !!user,
  });

  useEffect(() => {
    if (open) {
      setDownloads(getDownloads());
      setUpdatePreferenceState(getUpdatePreference());
      setConfirmClear(false);
    }
  }, [open]);

  useEffect(() => {
    const refresh = () => setUpdatePreferenceState(getUpdatePreference());
    window.addEventListener(UPDATE_PREFERENCE_EVENT, refresh);
    return () => window.removeEventListener(UPDATE_PREFERENCE_EVENT, refresh);
  }, []);

  const canUpload = !!adminQ.data && (adminQ.data.isAdmin || adminQ.data.isUploader);

  const displayName =
    profileQ.data?.display_name ||
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split("@")[0] ||
    "";
  const initials = displayName ? displayName.slice(0, 2).toUpperCase() : "?";

  const doLogout = async () => {
    await supabase.auth.signOut();
    qc.invalidateQueries();
    router.invalidate();
    setConfirmLogout(false);
    setOpen(false);
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          aria-label="Abrir menu"
          className="inline-flex items-center justify-center h-9 w-9 rounded-md hover:bg-secondary transition"
        >
          <Menu className="h-5 w-5" />
        </button>
      </SheetTrigger>
      <SheetContent
        side="left"
        className="w-full max-w-[360px] p-0 flex flex-col gap-0 bg-background"
      >
        <SheetHeader className="sr-only">
          <SheetTitle>Menu</SheetTitle>
        </SheetHeader>

        {/* Hero / Profile header */}
        <div className="relative overflow-hidden border-b border-border bg-card-gradient">
          <div className="absolute inset-0 opacity-40 bg-[radial-gradient(circle_at_top_right,hsl(var(--primary)/0.35),transparent_60%)] pointer-events-none" />
          <div className="relative px-6 pt-6 pb-5">
            {user ? (
              <Link
                to="/profile"
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 group"
              >
                <Avatar className="h-14 w-14 border-2 border-primary/40 shadow-glow">
                  {profileQ.data?.avatar_url && (
                    <AvatarImage src={profileQ.data.avatar_url} alt={displayName} />
                  )}
                  <AvatarFallback className="bg-primary/20 text-primary font-bold text-lg">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold truncate group-hover:text-primary transition">
                    {displayName}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {adminQ.data?.isAdmin && (
                      <Badge variant="default" className="text-[10px] h-4 px-1.5">admin</Badge>
                    )}
                    {adminQ.data?.isModerator && (
                      <Badge variant="secondary" className="text-[10px] h-4 px-1.5">moderator</Badge>
                    )}
                    {adminQ.data?.isUploader && (
                      <Badge variant="secondary" className="text-[10px] h-4 px-1.5">uploader</Badge>
                    )}
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition" />
              </Link>
            ) : (
              <div className="flex items-center gap-3">
                <Avatar className="h-14 w-14 border border-border">
                  <AvatarFallback className="bg-muted">
                    <User className="h-6 w-6 text-muted-foreground" />
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">Visitante</p>
                  <p className="text-xs text-muted-foreground">Entre para acompanhar downloads e perfil</p>
                </div>
              </div>
            )}

            {/* Quick actions */}
            <div className="mt-4 flex gap-2">
              {user ? (
                <Button variant="outline" size="sm" onClick={() => setConfirmLogout(true)} className="flex-1">
                  <LogOut className="h-4 w-4" /> Sair
                </Button>
              ) : (
                <Button asChild size="sm" className="flex-1 shadow-glow" onClick={() => setOpen(false)}>
                  <Link to="/login"><LogIn className="h-4 w-4" /> Entrar</Link>
                </Button>
              )}
              {adminQ.data?.isAdmin && (
                <Button asChild variant="secondary" size="sm" onClick={() => setOpen(false)}>
                  <Link to="/admin"><Shield className="h-4 w-4" /> Admin</Link>
                </Button>
              )}
            </div>
          </div>
        </div>


        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {user && <BlocktalsCard userId={user.id} />}

          {user && (
            <nav className="px-2 pt-2 grid grid-cols-2 gap-1">
              <Link to="/chat" onClick={() => setOpen(false)}
                className="flex items-center gap-2 px-3 py-2.5 rounded-md hover:bg-secondary text-sm">
                <MessageSquare className="h-4 w-4 text-primary" /> Mensagens
              </Link>
              <Link to="/support" onClick={() => setOpen(false)}
                className="flex items-center gap-2 px-3 py-2.5 rounded-md hover:bg-secondary text-sm">
                <LifeBuoy className="h-4 w-4 text-primary" /> Suporte
              </Link>
              {(adminQ.data?.isAdmin || adminQ.data?.isModerator) && (
                <Link to="/chat/admin" onClick={() => setOpen(false)}
                  className="col-span-2 flex items-center gap-2 px-3 py-2.5 rounded-md hover:bg-secondary text-sm border border-primary/20">
                  <Shield className="h-4 w-4 text-primary" /> Sala dos Admins
                </Link>
              )}
            </nav>
          )}
          {!user && (
            <div className="px-2 pt-2">
              <Link to="/support" onClick={() => setOpen(false)}
                className="flex items-center gap-2 px-3 py-2.5 rounded-md hover:bg-secondary text-sm">
                <LifeBuoy className="h-4 w-4 text-primary" /> Suporte
              </Link>
            </div>
          )}
          {user?.email === "samueldejesussouza524@gmail.com" && (
            <div className="px-4 pt-3">
              <Button asChild variant="outline" className="w-full justify-start gap-2 border-primary/30 hover:bg-primary/10" onClick={() => setOpen(false)}>
                <Link to="/owner"><Crown className="h-4 w-4 text-primary" /> Painel do Owner</Link>
              </Button>
            </div>
          )}
          {canUpload && (
            <div className="px-4 pt-3">
              <Button
                asChild
                variant="outline"
                className="w-full justify-start gap-2 border-primary/30 hover:bg-primary/10"
                onClick={() => setOpen(false)}
              >
                <Link to="/admin"><Upload className="h-4 w-4 text-primary" /> Publicar app ou jogo</Link>
              </Button>
            </div>
          )}

          <div className="px-4 pt-3">
            <Button asChild variant="outline" className="w-full justify-start gap-2" onClick={() => setOpen(false)}>
              <Link to="/library"><Library className="h-4 w-4 text-primary" /> Meus apps e atualizações</Link>
            </Button>
          </div>

          <Accordion type="multiple" defaultValue={["downloads", "settings"]} className="px-2 py-2">
            {/* Downloads */}
            <AccordionItem value="downloads" className="border-none">
              <AccordionTrigger className="px-2 py-3 hover:no-underline rounded-md hover:bg-secondary/50">
                <span className="flex items-center gap-2 text-sm font-medium">
                  <Download className="h-4 w-4 text-primary" /> Meus downloads
                  {downloads.length > 0 && (
                    <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-[10px]">
                      {downloads.length}
                    </Badge>
                  )}
                </span>
              </AccordionTrigger>
              <AccordionContent className="px-2 pb-2">
                {downloads.length === 0 ? (
                  <p className="text-xs text-muted-foreground px-2 py-3">Nenhum download ainda.</p>
                ) : (
                  <>
                    <ul className="space-y-0.5">
                      {downloads.slice(0, 10).map((d) => (
                        <li key={d.slug}>
                          <Link
                            to="/game/$slug"
                            params={{ slug: d.slug }}
                            onClick={() => setOpen(false)}
                            className="flex items-center justify-between gap-2 px-2 py-2 rounded-md text-sm hover:bg-secondary group"
                          >
                            <span className="min-w-0 flex-1"><span className="block truncate">{d.title}</span>{d.version && <span className="block text-[10px] text-muted-foreground">v{d.version}</span>}</span>
                            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-2 px-2">
                      {confirmClear ? (
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="destructive"
                            className="flex-1 h-7 text-xs"
                            onClick={() => { clearDownloads(); setDownloads([]); setConfirmClear(false); }}
                          >
                            Confirmar
                          </Button>
                          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setConfirmClear(false)}>
                            Cancelar
                          </Button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmClear(true)}
                          className="text-xs text-muted-foreground hover:text-destructive flex items-center gap-1"
                        >
                          <Trash2 className="h-3 w-3" /> Limpar histórico
                        </button>
                      )}
                    </div>
                  </>
                )}
              </AccordionContent>
            </AccordionItem>

            {/* Settings */}
            <AccordionItem value="settings" className="border-none">
              <AccordionTrigger className="px-2 py-3 hover:no-underline rounded-md hover:bg-secondary/50">
                <span className="flex items-center gap-2 text-sm font-medium">
                  <Settings className="h-4 w-4 text-primary" /> Configurações
                </span>
              </AccordionTrigger>
              <AccordionContent className="px-2 pb-2">
                <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-md bg-card/40 border border-border">
                  <span className="flex items-center gap-2 text-sm">
                    {theme === "dark" ? (
                      <Moon className="h-4 w-4 text-primary" />
                    ) : (
                      <Sun className="h-4 w-4 text-primary" />
                    )}
                    Tema {theme === "dark" ? "escuro" : "claro"}
                  </span>
                  <Switch
                    checked={theme === "dark"}
                    onCheckedChange={(c) => setTheme(c ? "dark" : "light")}
                    aria-label="Alternar tema"
                  />
                </div>
                <div className="mt-1 flex items-center justify-between gap-3 px-3 py-2.5 rounded-md bg-card/40 border border-border">
                  <span>
                    <span className="flex items-center gap-2 text-sm"><RefreshCw className="h-4 w-4 text-primary" /> Atualização automática</span>
                    <span className="mt-1 block text-[10px] text-muted-foreground">Baixa novas versões ao abrir a loja</span>
                  </span>
                  <Switch
                    checked={updatePreference === "automatic"}
                    onCheckedChange={(checked) => {
                      const value = checked ? "automatic" : "manual";
                      setUpdatePreference(value);
                      setUpdatePreferenceState(value);
                    }}
                    aria-label="Atualização automática"
                  />
                </div>
                {user && (
                  <Link
                    to="/profile"
                    onClick={() => setOpen(false)}
                    className="mt-1 flex items-center justify-between px-3 py-2.5 rounded-md hover:bg-secondary text-sm"
                  >
                    <span className="flex items-center gap-2">
                      <UserCircle2 className="h-4 w-4 text-primary" /> Editar perfil
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                  </Link>
                )}
              </AccordionContent>
            </AccordionItem>

            {/* About */}
            <AccordionItem value="about" className="border-none">
              <AccordionTrigger className="px-2 py-3 hover:no-underline rounded-md hover:bg-secondary/50">
                <span className="flex items-center gap-2 text-sm font-medium">
                  <Info className="h-4 w-4 text-primary" /> Sobre & ajuda
                </span>
              </AccordionTrigger>
              <AccordionContent className="px-3 pb-2 space-y-2 text-sm text-muted-foreground">
                <p className="leading-relaxed">
                  <span className="text-foreground font-medium">Carnoblox Store</span> é uma loja de apps e jogos em APK para Android.
                </p>
                <p className="text-xs">
                  Dúvidas?{" "}
                  <a href="mailto:samueldejesussouza524@gmail.com" className="text-primary hover:underline">
                    Contato
                  </a>
                </p>
                <p className="text-xs flex items-center gap-1 pt-2 border-t border-border/60">
                  <Sparkles className="h-3 w-3 text-primary" />
                  Abra o APK baixado para continuar no instalador do Android. Atualize sem desinstalar a versão atual.
                </p>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>

        {/* Footer */}
        <div className="border-t border-border px-4 py-3 text-[11px] text-muted-foreground flex items-center justify-between">
          <span>Carnoblox Store <span className="text-foreground/70">v{APP_VERSION}</span></span>
          <span>Midnight Gamer</span>
        </div>
      </SheetContent>

      <AlertDialog open={confirmLogout} onOpenChange={setConfirmLogout}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sair da conta?</AlertDialogTitle>
            <AlertDialogDescription>
              Você precisará entrar novamente para acessar seu perfil e downloads.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={doLogout}>Sair</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Sheet>
  );
}

function BlocktalsCard({ userId }: { userId: string }) {
  const balFn = _useServerFnAlias(getMyBalance);
  const q = useQuery({ queryKey: ["blocktals", userId], queryFn: () => balFn() });
  return (
    <div className="mx-4 mt-3 rounded-xl border border-primary/30 bg-gradient-to-br from-primary/10 to-card p-3 flex items-center gap-3">
      <BlocktalIcon className="h-9 w-9" />
      <div className="flex-1 min-w-0">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Seu saldo</p>
        <p className="text-lg font-bold leading-none">{q.data?.blocktals ?? 0} <span className="text-xs font-medium text-muted-foreground">Blocktals</span></p>
      </div>
      <BuyDialog>
        <Button size="sm" className="gap-1 shadow-glow"><Sparkles className="h-3.5 w-3.5" /> Obter</Button>
      </BuyDialog>
    </div>
  );
}
