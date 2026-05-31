import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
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
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Toaster } from "@/components/ui/sonner";
import { Gamepad2, LogIn, LogOut, Shield } from "lucide-react";
import { ThemeProvider } from "@/components/theme-provider";
import { AppDrawer } from "@/components/app-drawer";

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

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">Algo deu errado</h1>
        <p className="mt-2 text-sm text-muted-foreground">{error.message}</p>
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
      { title: "ApkArcade — Catálogo privado de jogos em APK" },
      { name: "description", content: "ApkArcade é um catálogo privado e curado de jogos em APK para Android, com download direto, sem links externos nem redirecionamentos." },
      { property: "og:site_name", content: "ApkArcade" },
      { property: "og:type", content: "website" },
      { property: "og:title", content: "ApkArcade — Catálogo privado de jogos em APK" },
      { name: "twitter:title", content: "ApkArcade — Catálogo privado de jogos em APK" },
      { property: "og:description", content: "ApkArcade é um catálogo privado e curado de jogos em APK para Android, com download direto, sem links externos nem redirecionamentos." },
      { name: "twitter:description", content: "ApkArcade é um catálogo privado e curado de jogos em APK para Android, com download direto, sem links externos nem redirecionamentos." },
      { property: "og:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/fa9baea9-9cd4-43c5-91c3-5d93642dc8aa" },
      { name: "twitter:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/fa9baea9-9cd4-43c5-91c3-5d93642dc8aa" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "ApkArcade",
          description: "Catálogo privado e curado de jogos em APK para Android.",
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
  const router = useRouter();
  const qc = useQueryClient();
  const handleLogout = async () => {
    await supabase.auth.signOut();
    qc.invalidateQueries();
    router.invalidate();
  };
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/70 backdrop-blur-lg">
      <div className="mx-auto max-w-6xl px-6 h-14 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AppDrawer />
          <Link to="/" className="flex items-center gap-2 font-bold tracking-tight">
            <Gamepad2 className="h-5 w-5 text-primary" />
            ApkArcade
          </Link>
        </div>
        <nav className="flex items-center gap-2 text-sm">
          {user ? (
            <>
              <Link
                to="/admin"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md hover:bg-secondary transition"
              >
                <Shield className="h-4 w-4" /> Admin
              </Link>
              <button
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md hover:bg-secondary transition text-muted-foreground"
              >
                <LogOut className="h-4 w-4" /> Sair
              </button>
            </>
          ) : (
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md hover:bg-secondary transition"
            >
              <LogIn className="h-4 w-4" /> Entrar
            </Link>
          )}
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
        <Outlet />
        <Toaster theme="dark" />
      </ThemeProvider>
    </QueryClientProvider>
  );
}
