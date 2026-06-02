import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import {
  getMyProfile, updateMyProfile, createAvatarUploadUrl, checkIsAdmin,
} from "@/lib/games.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Camera, LogOut, Shield, Save } from "lucide-react";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Meu perfil — Carnoblox Games" },
      { name: "description", content: "Gerencie seu perfil no Carnoblox Games." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const profileFn = useServerFn(getMyProfile);
  const updateFn = useServerFn(updateMyProfile);
  const avatarUrlFn = useServerFn(createAvatarUploadUrl);
  const rolesFn = useServerFn(checkIsAdmin);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/login" });
  }, [user, loading, navigate]);

  const profileQ = useQuery({
    queryKey: ["myProfile", user?.id],
    queryFn: () => profileFn(),
    enabled: !!user,
  });
  const rolesQ = useQuery({
    queryKey: ["roles", user?.id],
    queryFn: () => rolesFn(),
    enabled: !!user,
  });

  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (profileQ.data) {
      setName(profileQ.data.display_name ?? "");
      setBio(profileQ.data.bio ?? "");
    }
  }, [profileQ.data]);

  const handleAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Máximo 5MB");
      return;
    }
    try {
      setUploading(true);
      const signed = await avatarUrlFn({ data: { fileName: file.name } });
      const up = await supabase.storage.from("avatars").uploadToSignedUrl(
        signed.path, signed.token, file, { contentType: file.type, upsert: true },
      );
      if (up.error) throw up.error;
      await updateFn({ data: { avatarPath: signed.path } });
      qc.invalidateQueries({ queryKey: ["myProfile"] });
      toast.success("Avatar atualizado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      await updateFn({ data: { displayName: name, bio } });
      qc.invalidateQueries({ queryKey: ["myProfile"] });
      toast.success("Perfil salvo");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro");
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    qc.invalidateQueries();
    navigate({ to: "/" });
  };

  if (loading || !user) {
    return <div className="p-12 text-center text-muted-foreground">Carregando...</div>;
  }

  const initials = (name || user.email || "?").slice(0, 2).toUpperCase();
  const roles = rolesQ.data?.roles ?? [];

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-bold">Meu perfil</h1>
        <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">← Voltar</Link>
      </div>

      <div className="rounded-2xl border border-border bg-card-gradient p-6 shadow-card space-y-6">
        {/* Avatar */}
        <div className="flex items-center gap-4">
          <button
            onClick={() => fileRef.current?.click()}
            className="relative group"
            disabled={uploading}
            aria-label="Trocar avatar"
          >
            <Avatar className="h-20 w-20 border-2 border-primary/40 shadow-glow">
              {profileQ.data?.avatar_url && (
                <AvatarImage src={profileQ.data.avatar_url} alt={name} />
              )}
              <AvatarFallback className="bg-primary/20 text-primary font-bold text-2xl">
                {initials}
              </AvatarFallback>
            </Avatar>
            <span className="absolute inset-0 flex items-center justify-center bg-black/60 rounded-full opacity-0 group-hover:opacity-100 transition">
              <Camera className="h-5 w-5 text-white" />
            </span>
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={handleAvatar} />
          <div className="flex-1 min-w-0">
            <p className="text-sm text-muted-foreground">Email</p>
            <p className="font-mono text-sm truncate">{user.email}</p>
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
          <Label htmlFor="name">Nome de exibição</Label>
          <Input
            id="name" value={name} onChange={(e) => setName(e.target.value)}
            maxLength={80} className="mt-1"
          />
        </div>

        <div>
          <Label htmlFor="bio">Bio</Label>
          <Textarea
            id="bio" value={bio} onChange={(e) => setBio(e.target.value)}
            rows={4} maxLength={500} placeholder="Fale algo sobre você (até 500 caracteres)"
            className="mt-1"
          />
        </div>

        <div className="flex gap-3 pt-2">
          <Button onClick={handleSave} disabled={saving} className="shadow-glow gap-2 flex-1">
            <Save className="h-4 w-4" /> {saving ? "Salvando..." : "Salvar alterações"}
          </Button>
          <Button onClick={handleLogout} variant="outline" className="gap-2">
            <LogOut className="h-4 w-4" /> Sair
          </Button>
        </div>
      </div>
    </div>
  );
}
