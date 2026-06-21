import { useEffect, useState } from "react";
import { Loader2, LogOut, Mail, Shield, User as UserIcon } from "lucide-react";
import { toast } from "sonner";
import { Card } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Button } from "../components/ui/button";
import { Separator } from "../components/ui/separator";
import { useAuth } from "@/contexts/AuthContext";
import { updateProfile } from "@/services/authService";

const roleLabels: Record<string, string> = {
  admin: "Administrateur",
  user: "Utilisateur",
};

function formatMemberSince(date?: string) {
  if (!date) return null;
  return new Date(date).toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
  });
}

export function Profile() {
  const { user, logout, setUser } = useAuth();
  const [name, setName] = useState(user?.name ?? "");
  const [savingName, setSavingName] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (user?.name) setName(user.name);
  }, [user?.name]);

  const userInitial = user?.name?.charAt(0).toUpperCase() ?? "?";
  const roleLabel = roleLabels[user?.role ?? ""] ?? user?.role ?? "Utilisateur";
  const memberSince = formatMemberSince(user?.created_at);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error("Le nom est requis");
      return;
    }
    if (trimmed === user?.name) {
      toast.message("Aucune modification");
      return;
    }

    setSavingName(true);
    try {
      const updated = await updateProfile({ name: trimmed });
      setUser(updated);
      setName(updated.name);
      toast.success("Profil mis à jour");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de la mise à jour");
    } finally {
      setSavingName(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) {
      toast.error("Remplissez tous les champs");
      return;
    }
    if (newPassword.length < 8) {
      toast.error("Le mot de passe doit contenir au moins 8 caractères");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Les mots de passe ne correspondent pas");
      return;
    }

    setSavingPassword(true);
    try {
      await updateProfile({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Mot de passe modifié");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors du changement de mot de passe");
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="erp-page mx-auto max-w-3xl">
      <Card className="overflow-hidden rounded-[28px] border border-border bg-card shadow-sm">
        <div className="bg-gradient-to-br from-[#635BFF]/10 via-[#FAFBFF] to-[#30D5E0]/10 px-4 py-6 sm:px-8 sm:py-8">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-[#635BFF] text-2xl font-semibold text-white shadow-lg shadow-[#635BFF]/25">
              {userInitial}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">Mon compte</p>
              <h1 className="mt-1 truncate text-2xl font-semibold text-foreground">{user?.name}</h1>
              <p className="mt-1 truncate text-sm text-muted-foreground">{user?.email}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#635BFF]/10 px-3 py-1 text-xs font-medium text-[#635BFF]">
                  <Shield className="h-3.5 w-3.5" />
                  {roleLabel}
                </span>
                {memberSince && (
                  <span className="text-xs text-muted-foreground">Membre depuis {memberSince}</span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-4 px-4 py-6 sm:grid-cols-2 sm:gap-6 sm:px-8 sm:py-8">
          <div className="flex items-center gap-3 rounded-[18px] bg-background px-4 py-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-card text-[#635BFF] shadow-sm">
              <Mail className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Email</p>
              <p className="truncate text-sm font-medium text-foreground">{user?.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-[18px] bg-background px-4 py-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-card text-[#30D5E0] shadow-sm">
              <UserIcon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Rôle</p>
              <p className="truncate text-sm font-medium text-foreground">{roleLabel}</p>
            </div>
          </div>
        </div>
      </Card>

      <Card className="rounded-[28px] border border-border bg-card p-4 shadow-sm sm:p-8">
        <h2 className="text-lg font-semibold text-foreground">Informations personnelles</h2>
        <p className="mt-1 text-sm text-muted-foreground">Modifiez votre nom affiché sur la plateforme.</p>
        <form onSubmit={handleSaveName} className="mt-6 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="profile-name">Nom complet</Label>
            <Input
              id="profile-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-12 rounded-[18px] border-border"
            />
          </div>
          <Button
            type="submit"
            disabled={savingName}
            className="w-full rounded-[14px] bg-[#635BFF] hover:bg-[#635BFF]/90 sm:w-auto"
          >
            {savingName ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enregistrer"}
          </Button>
        </form>
      </Card>

      <Card className="rounded-[28px] border border-border bg-card p-4 shadow-sm sm:p-8">
        <h2 className="text-lg font-semibold text-foreground">Sécurité</h2>
        <p className="mt-1 text-sm text-muted-foreground">Changez votre mot de passe de connexion.</p>
        <form onSubmit={handleChangePassword} className="mt-6 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="current-password">Mot de passe actuel</Label>
            <Input
              id="current-password"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="h-12 rounded-[18px] border-border"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="new-password">Nouveau mot de passe</Label>
              <Input
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="h-12 rounded-[18px] border-border"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirmer le mot de passe</Label>
              <Input
                id="confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="h-12 rounded-[18px] border-border"
              />
            </div>
          </div>
          <Button
            type="submit"
            variant="outline"
            disabled={savingPassword}
            className="w-full rounded-[14px] border-border sm:w-auto"
          >
            {savingPassword ? <Loader2 className="h-4 w-4 animate-spin" /> : "Changer le mot de passe"}
          </Button>
        </form>
      </Card>

      <Card className="erp-danger-zone p-4 sm:p-8">
        <h2 className="text-lg font-semibold text-foreground">Session</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Déconnectez-vous de votre compte sur cet appareil.
        </p>
        <Separator className="my-6 bg-red-200 dark:bg-red-500/25" />
        <Button
          type="button"
          variant="destructive"
          onClick={logout}
          className="w-full rounded-[14px] gap-2 sm:w-auto"
        >
          <LogOut className="h-4 w-4" />
          Déconnexion
        </Button>
      </Card>
    </div>
  );
}
