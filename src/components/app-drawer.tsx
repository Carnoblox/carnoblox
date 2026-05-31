import { Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Menu, User, Settings, Download, Info, LogIn, LogOut, Shield, Moon, Sun, Trash2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { useAuth } from "@/hooks/use-auth";
import { useTheme } from "@/components/theme-provider";
import { supabase } from "@/integrations/supabase/client";
import { checkIsAdmin } from "@/lib/games.functions";
import { getDownloads, clearDownloads, type DownloadEntry } from "@/lib/downloads";

export function AppDrawer() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [downloads, setDownloads] = useState<DownloadEntry[]>([]);
  const checkFn = useServerFn(checkIsAdmin);

  const adminQ = useQuery({
    queryKey: ["isAdmin", user?.id],
    queryFn: () => checkFn(),
    enabled: !!user,
  });

  useEffect(() => {
    if (open) setDownloads(getDownloads());
  }, [open]);

  const name =
    (user?.user_metadata?.full_name as string | undefined) ||
    (user?.user_metadata?.name as string | undefined) ||
    user?.email?.split("@")[0] ||
    "";
  const initials = name ? name.slice(0, 2).toUpperCase() : "?";

  const handleLogout = async () => {
    await supabase.auth.signOut();
    qc.invalidateQueries();
    router.invalidate();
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
      <SheetContent side="left" className="w-80 flex flex-col gap-0 p-0">
        <SheetHeader className="p-6 border-b border-border">
          <SheetTitle>Menu</SheetTitle>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto">
          {/* Perfil */}
          <section className="p-6 border-b border-border">
            <div className="flex items-center gap-3">
              <Avatar className="h-12 w-12 border border-border">
                <AvatarFallback className="bg-primary/20 text-primary font-semibold">
                  {user ? initials : <User className="h-5 w-5" />}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                {user ? (
                  <>
                    <p className="font-medium truncate">{name}</p>
                    <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">Não conectado</p>
                )}
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              {user ? (
                <Button variant="outline" size="sm" onClick={handleLogout} className="flex-1">
                  <LogOut className="h-4 w-4" /> Sair
                </Button>
              ) : (
                <Button asChild size="sm" className="flex-1" onClick={() => setOpen(false)}>
                  <Link to="/login"><LogIn className="h-4 w-4" /> Entrar</Link>
                </Button>
              )}
              {adminQ.data?.isAdmin && (
                <Button asChild variant="secondary" size="sm" onClick={() => setOpen(false)}>
                  <Link to="/admin"><Shield className="h-4 w-4" /> Admin</Link>
                </Button>
              )}
            </div>
          </section>

          {/* Configurações */}
          <section className="p-6 border-b border-border">
            <h3 className="text-xs uppercase tracking-wider text-muted-foreground font-semibold flex items-center gap-2 mb-3">
              <Settings className="h-3.5 w-3.5" /> Configurações
            </h3>
            <button
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              className="w-full flex items-center justify-between rounded-md border border-border bg-card/40 px-3 py-2.5 text-sm hover:bg-secondary transition"
            >
              <span className="flex items-center gap-2">
                {theme === "dark" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                Tema
              </span>
              <span className="text-xs text-muted-foreground">
                {theme === "dark" ? "Escuro" : "Claro"}
              </span>
            </button>
          </section>

          {/* Meus downloads */}
          <section className="p-6 border-b border-border">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs uppercase tracking-wider text-muted-foreground font-semibold flex items-center gap-2">
                <Download className="h-3.5 w-3.5" /> Meus downloads
              </h3>
              {downloads.length > 0 && (
                <button
                  onClick={() => { clearDownloads(); setDownloads([]); }}
                  className="text-xs text-muted-foreground hover:text-destructive flex items-center gap-1"
                >
                  <Trash2 className="h-3 w-3" /> Limpar
                </button>
              )}
            </div>
            {downloads.length === 0 ? (
              <p className="text-xs text-muted-foreground">Nenhum download ainda.</p>
            ) : (
              <ul className="space-y-1">
                {downloads.slice(0, 8).map((d) => (
                  <li key={d.slug}>
                    <Link
                      to="/game/$slug"
                      params={{ slug: d.slug }}
                      onClick={() => setOpen(false)}
                      className="block px-2 py-1.5 rounded text-sm hover:bg-secondary truncate"
                    >
                      {d.title}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Sobre */}
          <section className="p-6">
            <h3 className="text-xs uppercase tracking-wider text-muted-foreground font-semibold flex items-center gap-2 mb-3">
              <Info className="h-3.5 w-3.5" /> Sobre
            </h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              ApkArcade é um catálogo privado e curado de jogos em APK para Android.
            </p>
            <Separator className="my-3" />
            <p className="text-xs text-muted-foreground">
              Contato:{" "}
              <a
                href="mailto:samueldejesussouza524@gmail.com"
                className="text-primary hover:underline"
              >
                samueldejesussouza524@gmail.com
              </a>
            </p>
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}
