import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { useAuth } from "@/hooks/use-auth";
import { Toaster } from "@/components/ui/sonner";
import { LogIn, Store } from "lucide-react";
import { ThemeProvider } from "@/components/theme-provider";
import { AppDrawer } from "@/components/app-drawer";
import { BlocktalBadge } from "@/components/blocktal-badge";
import { UpdateManager } from "@/components/update-manager";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-glow">404</h1>
        <p className="mt-2 text-sm text-muted-foreground">Página não encontrada.</p>
        <Link to="/" className="mt-6 inline-block text-primary hover:underline">
          Voltar ao início
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  const normalizedError = error instanceof Error ? error : new Error("Erro desconhecido");
  console.error(normalizedError);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(normalizedError, { boundary: "tanstack_root_error_component" });
  }, [normalizedError]);
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">Algo deu errado</h1>
        <p className="mt-2 text-sm text-muted-foreground">{normalizedError.message}</p>
        <button
          onClick={() => { router.invalidate(); reset(); }}
          className="mt-6 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground"
        >
          Tentar novamente
        </button>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Carnoblox Store — Apps e jogos em APK" },
      { name: "description", content: "Carnoblox Store é uma loja de apps e jogos Android com downloads e atualizações sem desinstalar a versão anterior." },
      { property: "og:site_name", content: "Carnoblox Store" },
      { property: "og:type", content: "website" },
      { property: "og:title", content: "Carnoblox Store — Apps e jogos em APK" },
      { name: "twitter:title", content: "Carnoblox Store — Apps e jogos em APK" },
      { property: "og:description", content: "Apps e jogos Android com downloads e atualizações sem desinstalar a versão anterior." },
      { name: "twitter:description", content: "Apps e jogos Android com downloads e atualizações sem desinstalar a versão anterior." },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "Carnoblox Store",
          description: "Loja de apps e jogos em APK para Android.",
        }),
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <head><HeadContent /></head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function Header() {
  const { user } = useAuth();
  const navItems = [
    { to: "/", label: "Início" },
    { to: "/apps", label: "Apps" },
    { to: "/games", label: "Jogos" },
    { to: "/library", label: "Meus apps" },
  ] as const;
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-lg">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 flex items-center justify-between gap-2 min-h-14 flex-wrap py-2">
        <div className="flex items-center gap-2">
          <AppDrawer />
          <Link to="/" className="flex items-center gap-2 font-bold tracking-tight">
            <Store className="h-5 w-5 text-primary" />
            <span>Carnoblox <span className="text-primary">Store</span></span>
          </Link>
        </div>
        <div className="flex items-center gap-2">
          {user ? (
            <BlocktalBadge />
          ) : (
            <Link to="/login" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md hover:bg-secondary transition text-sm">
              <LogIn className="h-4 w-4" /> Entrar
            </Link>
          )}
        </div>
        <nav className="order-3 grid w-full grid-cols-4 gap-1 rounded-lg bg-card/40 p-1" aria-label="Seções da loja">
          {navItems.map((item) => (
            <Link key={item.to} to={item.to} activeOptions={{ exact: item.to === "/" }} activeProps={{ className: "bg-primary text-primary-foreground" }} className="rounded-md px-2 py-1.5 text-center text-xs sm:text-sm text-muted-foreground transition hover:bg-secondary hover:text-foreground">
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <Header />
        <UpdateManager />
        <Outlet />
        <Toaster theme="dark" />
      </ThemeProvider>
    </QueryClientProvider>
  );
}
