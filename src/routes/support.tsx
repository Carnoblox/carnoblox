import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { submitSupport } from "@/lib/social.functions";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { LifeBuoy, ArrowLeft, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/support")({
  head: () => ({
    meta: [
      { title: "Suporte — Carnoblox Store" },
      { name: "description", content: "Fale com a equipe do Carnoblox Store. Reportar bugs, sugestões e ajuda." },
      { property: "og:title", content: "Suporte — Carnoblox Store" },
      { property: "og:description", content: "Reporte bugs, peça ajuda ou envie uma sugestão." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SupportPage,
});

function SupportPage() {
  const { user } = useAuth();
  const fn = useServerFn(submitSupport);
  const [name, setName] = useState("");
  const [email, setEmail] = useState(user?.email ?? "");
  const [device, setDevice] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setSending(true);
      await fn({ data: { name: name || undefined, email, device, message } });
      setSent(true);
      toast.success("Mensagem enviada!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao enviar");
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <div className="mx-auto max-w-xl px-6 py-20 text-center">
        <CheckCircle2 className="h-16 w-16 text-primary mx-auto mb-4" />
        <h1 className="text-2xl font-bold">Recebido!</h1>
        <p className="text-muted-foreground mt-2">Em breve respondo no seu email.</p>
        <Link to="/" className="inline-block mt-6">
          <Button variant="outline"><ArrowLeft className="h-4 w-4" /> Voltar</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-6 py-10">
      <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6">
        <ArrowLeft className="h-4 w-4" /> Voltar
      </Link>
      <h1 className="text-3xl font-bold flex items-center gap-2"><LifeBuoy className="h-7 w-7 text-primary" /> Suporte</h1>
      <p className="text-muted-foreground mt-1">Reporte bugs, peça ajuda ou mande uma sugestão.</p>

      <form onSubmit={onSubmit} className="mt-8 space-y-4 rounded-2xl border border-border bg-card-gradient p-6 shadow-card">
        <div>
          <Label htmlFor="name">Nome (opcional)</Label>
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="mt-1" />
        </div>
        <div>
          <Label htmlFor="email">Email *</Label>
          <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={200} className="mt-1" />
        </div>
        <div>
          <Label htmlFor="device">Dispositivo * <span className="text-xs text-muted-foreground">(ex: Samsung A52, Android 13)</span></Label>
          <Input id="device" value={device} onChange={(e) => setDevice(e.target.value)} required maxLength={120} className="mt-1" />
        </div>
        <div>
          <Label htmlFor="message">Mensagem *</Label>
          <Textarea id="message" value={message} onChange={(e) => setMessage(e.target.value)} required rows={6} maxLength={4000} className="mt-1" />
        </div>
        <Button type="submit" disabled={sending} className="w-full shadow-glow">
          {sending ? "Enviando..." : "Enviar"}
        </Button>
      </form>
    </div>
  );
}
