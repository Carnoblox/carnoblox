import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import {
  updateMyProfile, createAvatarUploadUrl, checkIsAdmin,
} from "@/lib/games.functions";
import {
  getMyFullProfile, setMyBirthInfo, requestAccountDeletion, confirmAccountDeletion,
} from "@/lib/social.functions";
import { changeMyHandle, listMyBlocktalHistory, getMyBalance } from "@/lib/currency.functions";
import { BlocktalIcon } from "@/components/blocktal-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  InputOTP, InputOTPGroup, InputOTPSlot,
} from "@/components/ui/input-otp";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { Camera, Shield, Save, AtSign, Trash2, Cake } from "lucide-react";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Meu perfil — Carnoblox Store" },
      { name: "description", content: "Gerencie seu perfil no Carnoblox Store." },
      { property: "og:title", content: "Meu perfil — Carnoblox Store" },
      { property: "og:description", content: "Gerencie seu perfil, @ e preferências na loja." },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const profileFn = useServerFn(getMyFullProfile);
  const updateFn = useServerFn(updateMyProfile);
  const avatarUrlFn = useServerFn(createAvatarUploadUrl);
  const rolesFn = useServerFn(checkIsAdmin);
  const handleFn = useServerFn(changeMyHandle);
  const birthFn = useServerFn(setMyBirthInfo);
  const reqDelFn = useServerFn(requestAccountDeletion);
  const confDelFn = useServerFn(confirmAccountDeletion);
  const balFn = useServerFn(getMyBalance);
  const histFn = useServerFn(listMyBlocktalHistory);
  const balQ = useQuery({ queryKey: ["blocktals", user?.id], queryFn: () => balFn(), enabled: !!user });
  const histQ = useQuery({ queryKey: ["blocktalHistory", user?.id], queryFn: () => histFn(), enabled: !!user });
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (!loading && !user) navigate({ to: "/login" }); }, [user, loading, navigate]);

  const profileQ = useQuery({ queryKey: ["myFullProfile", user?.id], queryFn: () => profileFn(), enabled: !!user });
  const rolesQ = useQuery({ queryKey: ["roles", user?.id], queryFn: () => rolesFn(), enabled: !!user });

  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [handle, setHandle] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [showBirthDate, setShowBirthDate] = useState(false);
  const [saving, setSaving] = useState(false);

  // delete account flow
  const [delStep, setDelStep] = useState<"idle" | "sent">("idle");
  const [delCode, setDelCode] = useState("");
  const [delBusy, setDelBusy] = useState(false);

  useEffect(() => {
    if (profileQ.data) {
      setName(profileQ.data.display_name ?? "");
      setBio(profileQ.data.bio ?? "");
      setHandle(profileQ.data.handle ?? "");
      setBirthDate(profileQ.data.birth_date ?? "");
      setShowBirthDate(profileQ.data.show_birth_date ?? false);
    }
  }, [profileQ.data]);

  const handleAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { toast.error("Máximo 5MB"); return; }
    try {
      const signed = await avatarUrlFn({ data: { fileName: file.name } });
      const up = await supabase.storage.from("avatars").uploadToSignedUrl(
        signed.path, signed.token, file, { contentType: file.type, upsert: true });
      if (up.error) throw up.error;
      await updateFn({ data: { avatarPath: signed.path } });
      qc.invalidateQueries({ queryKey: ["myFullProfile"] });
      toast.success("Avatar atualizado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      await updateFn({ data: { displayName: name, bio } });
      if (handle && handle !== profileQ.data?.handle) {
        const r = await handleFn({ data: { handle } });
        if (r.charged > 0) toast.success(`@ trocado por ${r.charged} Blocktals`);
      }
      await birthFn({ data: { birthDate: birthDate || null, showBirthDate } });
      qc.invalidateQueries({ queryKey: ["myFullProfile"] });
      qc.invalidateQueries({ queryKey: ["blocktals"] });
      qc.invalidateQueries({ queryKey: ["blocktalHistory"] });
      toast.success("Perfil salvo");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro");
    } finally {
      setSaving(false);
    }
  };

  const handleRequestDelete = async () => {
    try {
      setDelBusy(true);
      await reqDelFn();
      setDelStep("sent");
      toast.success("Código enviado para seu email");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
    } finally {
      setDelBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    try {
      setDelBusy(true);
      await confDelFn({ data: { code: delCode } });
      await supabase.auth.signOut();
      qc.invalidateQueries();
      toast.success("Conta excluída");
      navigate({ to: "/" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
    } finally {
      setDelBusy(false);
    }
  };

  if (loading || !user) return <div className="p-12 text-center text-muted-foreground">Carregando...</div>;

  const initials = (name || user.email || "?").slice(0, 2).toUpperCase();
  const roles = rolesQ.data?.roles ?? [];
  const hasHandle = !!profileQ.data?.handle;

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-bold">Meu perfil</h1>
        <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">← Voltar</Link>
      </div>

      <div className="rounded-2xl border border-border bg-card-gradient p-6 shadow-card space-y-6">
        <div className="flex items-center gap-4">
          <button onClick={() => fileRef.current?.click()} className="relative group" aria-label="Trocar avatar">
            <Avatar className="h-20 w-20 border-2 border-primary/40 shadow-glow">
              {profileQ.data?.avatar_url && <AvatarImage src={profileQ.data.avatar_url} alt={name} />}
              <AvatarFallback className="bg-primary/20 text-primary font-bold text-2xl">{initials}</AvatarFallback>
            </Avatar>
            <span className="absolute inset-0 flex items-center justify-center bg-black/60 rounded-full opacity-0 group-hover:opacity-100 transition">
              <Camera className="h-5 w-5 text-white" />
            </span>
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={handleAvatar} />
          <div className="flex-1 min-w-0">
            <p className="text-sm text-muted-foreground">Email</p>
            <p className="font-mono text-sm truncate">{user.email}</p>
            {hasHandle && (
              <Link to="/u/$handle" params={{ handle: profileQ.data!.handle! }}
                className="text-xs text-primary hover:underline flex items-center gap-0.5 mt-1">
                <AtSign className="h-3 w-3" />{profileQ.data!.handle}
              </Link>
            )}
            {roles.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {roles.map((r) => (
                  <Badge key={r} variant={r === "admin" ? "default" : "secondary"} className="text-[10px]">
                    <Shield className="h-2.5 w-2.5 mr-1" /> {r}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </div>

        <div>
          <Label htmlFor="handle" className="flex items-center gap-1">
            <AtSign className="h-3 w-3" /> @ único
            {hasHandle && <span className="text-xs text-muted-foreground">(trocar custa 5 Blocktals)</span>}
          </Label>
          <Input id="handle" value={handle} onChange={(e) => setHandle(e.target.value.replace(/[^a-zA-Z0-9_.]/g, "").toLowerCase())}
            maxLength={20} minLength={3} placeholder="seu_handle" className="mt-1" />
          <p className="text-[11px] text-muted-foreground mt-1">3 a 20 caracteres: letras, números, _ e . — {hasHandle ? "trocar custa 5 Blocktals." : "primeira escolha é gratuita."}</p>
        </div>

        <div>
          <Label htmlFor="name">Nome de exibição</Label>
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="mt-1" />
        </div>

        <div>
          <Label htmlFor="bio">Bio</Label>
          <Textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} rows={4} maxLength={500} className="mt-1" />
        </div>

        <div className="grid grid-cols-[1fr_auto] gap-3 items-end">
          <div>
            <Label htmlFor="birth" className="flex items-center gap-1"><Cake className="h-3 w-3" /> Data de nascimento</Label>
            <Input id="birth" type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="mt-1" />
            <p className="text-[11px] text-muted-foreground mt-1">Necessária pra usar o chat. Usada para limitar contatos por idade.</p>
          </div>
          <label className="flex items-center gap-2 text-xs pb-2.5">
            <Switch checked={showBirthDate} onCheckedChange={setShowBirthDate} /> Mostrar idade no perfil
          </label>
        </div>

        <div className="flex gap-3 pt-2">
          <Button onClick={handleSave} disabled={saving} className="shadow-glow gap-2 flex-1">
            <Save className="h-4 w-4" /> {saving ? "Salvando..." : "Salvar alterações"}
          </Button>
        </div>
      </div>

      {/* Blocktals */}
      <div className="mt-8 rounded-2xl border border-primary/30 bg-card-gradient p-6">
        <h2 className="font-semibold flex items-center gap-2"><BlocktalIcon className="h-5 w-5" /> Blocktals</h2>
        <p className="text-sm text-muted-foreground mt-1">Seu saldo atual: <span className="font-bold text-foreground">{balQ.data?.blocktals ?? 0}</span></p>
        <div className="mt-4 space-y-1.5 max-h-56 overflow-y-auto">
          {histQ.data?.length === 0 && <p className="text-xs text-muted-foreground">Sem movimentações ainda.</p>}
          {histQ.data?.map((t) => (
            <div key={t.id} className="flex items-center justify-between text-xs px-3 py-2 rounded-md bg-card/40 border border-border/40">
              <span className="truncate flex-1">{t.reason}</span>
              <span className={`font-bold tabular-nums ${t.amount > 0 ? "text-green-500" : "text-destructive"}`}>
                {t.amount > 0 ? "+" : ""}{t.amount}
              </span>
            </div>
          ))}
        </div>
      </div>


      {/* Danger zone */}
      <div className="mt-8 rounded-2xl border border-destructive/30 bg-destructive/5 p-6">
        <h2 className="font-semibold text-destructive flex items-center gap-2"><Trash2 className="h-4 w-4" /> Excluir conta</h2>
        <p className="text-sm text-muted-foreground mt-1">Apaga seu perfil, mensagens, avaliações e roles. Envio de código por email para confirmar.</p>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" size="sm" className="mt-3">Excluir minha conta</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Excluir conta</AlertDialogTitle>
              <AlertDialogDescription>
                Esta ação é permanente. Vamos enviar um código de 6 dígitos para <strong>{user.email}</strong> para confirmar.
              </AlertDialogDescription>
            </AlertDialogHeader>
            {delStep === "idle" ? (
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <Button variant="destructive" onClick={handleRequestDelete} disabled={delBusy}>
                  {delBusy ? "Enviando…" : "Enviar código"}
                </Button>
              </AlertDialogFooter>
            ) : (
              <div className="space-y-4">
                <p className="text-sm">Digite o código que enviamos:</p>
                <div className="flex justify-center">
                  <InputOTP maxLength={6} value={delCode} onChange={setDelCode}>
                    <InputOTPGroup>
                      {[0,1,2,3,4,5].map((i) => <InputOTPSlot key={i} index={i} />)}
                    </InputOTPGroup>
                  </InputOTP>
                </div>
                <AlertDialogFooter>
                  <AlertDialogCancel onClick={() => { setDelStep("idle"); setDelCode(""); }}>Cancelar</AlertDialogCancel>
                  <Button variant="destructive" disabled={delCode.length !== 6 || delBusy} onClick={handleConfirmDelete}>
                    {delBusy ? "Excluindo…" : "Confirmar exclusão"}
                  </Button>
                </AlertDialogFooter>
              </div>
            )}
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
