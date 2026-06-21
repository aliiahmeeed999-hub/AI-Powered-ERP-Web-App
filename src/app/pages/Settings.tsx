import { useEffect, useState } from "react";
import { Building, Users, Shield, Sparkles, CreditCard, Bell, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Card } from "../components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Button } from "../components/ui/button";
import { Switch } from "../components/ui/switch";
import { Separator } from "../components/ui/separator";
import { fetchSettings, updateSettings, fetchUsers, inviteUser, updateUser, uploadCompanyLogo } from "@/services/platformService";
import { fetchInvoices } from "@/services/documentService";
import { useAuth } from "@/contexts/AuthContext";

const emptySettings: Record<string, string> = {
  companyName: "",
  companyLegalName: "",
  companyIce: "",
  companyRc: "",
  companyAddress: "",
  companyCity: "Casablanca",
  companyPhone: "0674964545",
  companyEmail: "",
  companyIf: "",
  companyTp: "",
  companyCapital: "",
  companyContact: "ZAKARIA MANSOUR",
  companyLogoUrl: "",
  aiEnabled: "true",
  aiAutoValidation: "true",
  aiConfidenceThreshold: "85",
  aiVoiceProcessing: "false",
  aiMachineLearning: "false",
  notificationsQuotes: "true",
  notificationsPayments: "true",
  notificationsOverdue: "true",
  notificationsDocuments: "true",
  notificationsLowConfidence: "true",
  notificationsWeeklyReport: "false",
  notificationsMonthlyReport: "false",
  notificationsEmail: "true",
};

function parseBool(value: string | undefined, fallback = false) {
  if (value === undefined) return fallback;
  return value === "true";
}

export function Settings() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin" || user?.role === "owner";
  const [settings, setSettings] = useState<Record<string, string>>(emptySettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [users, setUsers] = useState<Array<{ id: string; name: string; email: string; role: string; roleKey?: string; status: string }>>([]);
  const [roles, setRoles] = useState<Array<{ role: string; permissions: string[] }>>([]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({ name: "", email: "", password: "" });
  const [editingUser, setEditingUser] = useState<{ id: string; name: string; role: string } | null>(null);
  const [logoUploading, setLogoUploading] = useState(false);
  const [billingInvoices, setBillingInvoices] = useState<Array<{ id: string; date: string; amount: string }>>([]);

  useEffect(() => {
    Promise.all([fetchSettings(), fetchUsers(), fetchInvoices()])
      .then(([settingsData, usersData, invoices]) => {
        setSettings({ ...emptySettings, ...settingsData });
        setUsers(usersData.users);
        setRoles(usersData.roles);
        setBillingInvoices(
          invoices.map((i) => ({ id: i.id, date: i.date, amount: i.amount })),
        );
      })
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : "Erreur lors du chargement");
      })
      .finally(() => setLoading(false));
  }, []);

  const setField = (key: string, value: string) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const setBoolField = (key: string, value: boolean) => {
    setField(key, value ? "true" : "false");
  };

  const saveSection = async (section: string, keys: string[]) => {
    setSaving(section);
    try {
      const payload = Object.fromEntries(keys.map((key) => [key, settings[key] ?? ""]));
      const updated = await updateSettings(payload);
      setSettings((prev) => ({ ...prev, ...updated }));
      toast.success("Paramètres enregistrés");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de l'enregistrement");
    } finally {
      setSaving(null);
    }
  };

  const handleInvite = async () => {
    try {
      const user = await inviteUser(inviteForm);
      setUsers((prev) => [...prev, user]);
      setInviteOpen(false);
      setInviteForm({ name: "", email: "", password: "" });
      toast.success("Utilisateur invité");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur");
    }
  };

  const handleLogoUpload = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Format image requis (PNG, JPG)");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Fichier trop volumineux (max 2 Mo)");
      return;
    }
    setLogoUploading(true);
    try {
      const result = await uploadCompanyLogo(file);
      setSettings((prev) => ({ ...prev, ...result.settings, companyLogoUrl: result.logoUrl }));
      toast.success("Logo mis à jour");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors du téléchargement");
    } finally {
      setLogoUploading(false);
    }
  };

  const handleSaveUser = async () => {
    if (!editingUser) return;
    try {
      const updated = await updateUser(editingUser.id, { name: editingUser.name, role: editingUser.role });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? { ...u, ...updated } : u)));
      setEditingUser(null);
      toast.success("Utilisateur mis à jour");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur");
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center p-6">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="erp-page">
      <Tabs defaultValue="company" className="space-y-6">
        <div className="erp-tabs-scroll">
        <TabsList className="h-auto min-h-9">
          <TabsTrigger value="company">
            <Building className="w-4 h-4 mr-2" />
            Entreprise
          </TabsTrigger>
          <TabsTrigger value="users">
            <Users className="w-4 h-4 mr-2" />
            Utilisateurs
          </TabsTrigger>
          <TabsTrigger value="permissions">
            <Shield className="w-4 h-4 mr-2" />
            Permissions
          </TabsTrigger>
          <TabsTrigger value="ai">
            <Sparkles className="w-4 h-4 mr-2" />
            Configuration IA
          </TabsTrigger>
          <TabsTrigger value="billing">
            <CreditCard className="w-4 h-4 mr-2" />
            Facturation
          </TabsTrigger>
          <TabsTrigger value="notifications">
            <Bell className="w-4 h-4 mr-2" />
            Notifications
          </TabsTrigger>
        </TabsList>
        </div>

        {/* Company Settings */}
        <TabsContent value="company">
          <Card className="p-4 space-y-6 sm:p-6">
            <div>
              <h3 className="text-lg font-semibold mb-4">Informations de l'Entreprise</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label htmlFor="company-name">Nom de l'entreprise</Label>
                  <Input
                    id="company-name"
                    value={settings.companyName}
                    onChange={(e) => setField("companyName", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="legal-name">Raison sociale</Label>
                  <Input
                    id="legal-name"
                    value={settings.companyLegalName}
                    onChange={(e) => setField("companyLegalName", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ice">ICE</Label>
                  <Input
                    id="ice"
                    placeholder="000000000000000"
                    value={settings.companyIce}
                    onChange={(e) => setField("companyIce", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="rc">RC</Label>
                  <Input
                    id="rc"
                    placeholder="123456"
                    value={settings.companyRc}
                    onChange={(e) => setField("companyRc", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="address">Adresse</Label>
                  <Input
                    id="address"
                    value={settings.companyAddress}
                    onChange={(e) => setField("companyAddress", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="city">Ville</Label>
                  <Input
                    id="city"
                    value={settings.companyCity}
                    onChange={(e) => setField("companyCity", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">Téléphone</Label>
                  <Input
                    id="phone"
                    value={settings.companyPhone}
                    onChange={(e) => setField("companyPhone", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={settings.companyEmail}
                    onChange={(e) => setField("companyEmail", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="company-if">IF (Identifiant Fiscal)</Label>
                  <Input
                    id="company-if"
                    value={settings.companyIf}
                    onChange={(e) => setField("companyIf", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="company-tp">TP (Taxe Professionnelle)</Label>
                  <Input
                    id="company-tp"
                    value={settings.companyTp}
                    onChange={(e) => setField("companyTp", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="company-capital">Capital social</Label>
                  <Input
                    id="company-capital"
                    value={settings.companyCapital}
                    onChange={(e) => setField("companyCapital", e.target.value)}
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="company-contact">Contact par défaut (documents)</Label>
                  <Input
                    id="company-contact"
                    value={settings.companyContact}
                    onChange={(e) => setField("companyContact", e.target.value)}
                  />
                </div>
              </div>
            </div>

            <Separator />

            <div>
              <h3 className="text-lg font-semibold mb-4">Logo & Branding</h3>
              <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-6">
                <div className="w-16 h-16 rounded-lg overflow-hidden bg-gradient-to-br from-[#6D5DFC] to-[#8B5CF6] flex items-center justify-center">
                  {settings.companyLogoUrl ? (
                    <img src={settings.companyLogoUrl} alt="Logo" className="h-full w-full object-contain bg-white dark:bg-white" />
                  ) : (
                    <Sparkles className="w-8 h-8 text-white" />
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="logo-upload" className="cursor-pointer">
                    <Button variant="outline" asChild disabled={logoUploading}>
                      <span>
                        {logoUploading ? (
                          <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        ) : (
                          <Upload className="h-4 w-4 mr-2" />
                        )}
                        Télécharger un logo
                      </span>
                    </Button>
                  </Label>
                  <input
                    id="logo-upload"
                    type="file"
                    accept="image/png,image/jpeg,image/jpg"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleLogoUpload(file);
                      e.target.value = "";
                    }}
                  />
                  <p className="text-sm text-muted-foreground">PNG, JPG jusqu'à 2MB</p>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                className="w-full bg-primary hover:bg-primary/90 sm:w-auto"
                disabled={saving === "company"}
                onClick={() =>
                  saveSection("company", [
                    "companyName",
                    "companyLegalName",
                    "companyIce",
                    "companyRc",
                    "companyAddress",
                    "companyCity",
                    "companyPhone",
                    "companyEmail",
                    "companyIf",
                    "companyTp",
                    "companyCapital",
                    "companyContact",
                  ])
                }
              >
                {saving === "company" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  "Enregistrer les modifications"
                )}
              </Button>
            </div>
          </Card>
        </TabsContent>

        {/* Users Management */}
        <TabsContent value="users">
          <Card className="p-4 space-y-6 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-lg font-semibold">Gestion des Utilisateurs</h3>
              {isAdmin ? (
                <Button className="w-full bg-primary hover:bg-primary/90 sm:w-auto" onClick={() => setInviteOpen(true)}>
                  Inviter un utilisateur
                </Button>
              ) : null}
            </div>

            {inviteOpen && (
              <div className="grid gap-3 rounded-lg border border-border p-4 md:grid-cols-3">
                <Input placeholder="Nom" value={inviteForm.name} onChange={(e) => setInviteForm((f) => ({ ...f, name: e.target.value }))} />
                <Input placeholder="Email" value={inviteForm.email} onChange={(e) => setInviteForm((f) => ({ ...f, email: e.target.value }))} />
                <Input placeholder="Mot de passe" type="password" value={inviteForm.password} onChange={(e) => setInviteForm((f) => ({ ...f, password: e.target.value }))} />
                <div className="md:col-span-3 flex gap-2 justify-end">
                  <Button variant="outline" onClick={() => setInviteOpen(false)}>Annuler</Button>
                  <Button onClick={handleInvite}>Créer</Button>
                </div>
              </div>
            )}

            <div className="space-y-4">
              {users.map((user) => (
                <div key={user.id} className="flex flex-col gap-4 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-primary text-white flex items-center justify-center font-medium">
                      {user.name.charAt(0)}
                    </div>
                    <div>
                      <p className="font-medium">{user.name}</p>
                      <p className="text-sm text-muted-foreground">{user.email}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:gap-4">
                    <span className="text-sm erp-text-success">{user.status}</span>
                    <Button variant="outline" size="sm" onClick={() => setEditingUser({ id: user.id, name: user.name, role: user.roleKey ?? "user" })}>
                      Modifier
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {editingUser && (
              <div className="grid gap-3 rounded-lg border border-border p-4 md:grid-cols-3">
                <Input
                  placeholder="Nom"
                  value={editingUser.name}
                  onChange={(e) => setEditingUser((u) => (u ? { ...u, name: e.target.value } : u))}
                />
                <select
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={editingUser.role}
                  onChange={(e) => setEditingUser((u) => (u ? { ...u, role: e.target.value } : u))}
                >
                  <option value="admin">admin</option>
                  <option value="user">user</option>
                  <option value="viewer">viewer</option>
                </select>
                <div className="md:col-span-3 flex gap-2 justify-end">
                  <Button variant="outline" onClick={() => setEditingUser(null)}>Annuler</Button>
                  <Button onClick={() => void handleSaveUser()}>Enregistrer</Button>
                </div>
              </div>
            )}
          </Card>
        </TabsContent>

        {/* Permissions */}
        <TabsContent value="permissions">
          <Card className="p-4 space-y-6 sm:p-6">
            <h3 className="text-lg font-semibold">Rôles & Permissions</h3>

            <div className="space-y-6">
              {roles.map((roleData, index) => (
                <div key={index} className="border border-border rounded-lg p-4 space-y-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <h4 className="font-semibold">{roleData.role}</h4>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {roleData.permissions.map((permission, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1 bg-primary/10 text-primary text-sm rounded-full"
                      >
                        {permission}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </TabsContent>

        {/* AI Configuration */}
        <TabsContent value="ai">
          <Card className="p-4 space-y-6 sm:p-6">
            <h3 className="text-lg font-semibold">Configuration de l'Intelligence Artificielle</h3>

            <div className="space-y-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium">Activation de l'IA</p>
                  <p className="text-sm text-muted-foreground">
                    Activer le traitement automatique des documents
                  </p>
                </div>
                <Switch
                  checked={parseBool(settings.aiEnabled, true)}
                  onCheckedChange={(v) => setBoolField("aiEnabled", v)}
                />
              </div>

              <Separator />

              <div className={`space-y-6 ${parseBool(settings.aiEnabled, true) ? "" : "opacity-50 pointer-events-none"}`}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium">Auto-validation</p>
                    <p className="text-sm text-muted-foreground">
                      Valider automatiquement les documents avec un score ≥ {settings.aiConfidenceThreshold}%
                    </p>
                  </div>
                  <Switch
                    checked={parseBool(settings.aiAutoValidation, true)}
                    onCheckedChange={(v) => setBoolField("aiAutoValidation", v)}
                    disabled={!parseBool(settings.aiEnabled, true)}
                  />
                </div>

                <Separator />

                <div className="space-y-3">
                  <Label>Seuil de confiance minimum</Label>
                  <div className="flex items-center gap-4">
                    <input
                      type="range"
                      min="70"
                      max="100"
                      value={settings.aiConfidenceThreshold}
                      onChange={(e) => setField("aiConfidenceThreshold", e.target.value)}
                      className="flex-1"
                      disabled={!parseBool(settings.aiEnabled, true)}
                    />
                    <span className="font-medium w-12 text-center">
                      {settings.aiConfidenceThreshold}%
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Les documents avec un score inférieur nécessiteront une validation manuelle
                  </p>
                </div>

                <Separator />

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium">Reconnaissance vocale</p>
                    <p className="text-sm text-muted-foreground">
                      Activer la transcription des notes vocales
                    </p>
                  </div>
                  <Switch
                    checked={parseBool(settings.aiVoiceProcessing, true)}
                    onCheckedChange={(v) => setBoolField("aiVoiceProcessing", v)}
                    disabled={!parseBool(settings.aiEnabled, true)}
                  />
                </div>

                <Separator />

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium">Apprentissage automatique</p>
                    <p className="text-sm text-muted-foreground">
                      Améliorer la précision avec vos données historiques
                    </p>
                  </div>
                  <Switch
                    checked={parseBool(settings.aiMachineLearning, false)}
                    onCheckedChange={(v) => setBoolField("aiMachineLearning", v)}
                    disabled={!parseBool(settings.aiEnabled, true)}
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                className="w-full bg-primary hover:bg-primary/90 sm:w-auto"
                disabled={saving === "ai"}
                onClick={() =>
                  saveSection("ai", [
                    "aiEnabled",
                    "aiAutoValidation",
                    "aiConfidenceThreshold",
                    "aiVoiceProcessing",
                    "aiMachineLearning",
                  ])
                }
              >
                {saving === "ai" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  "Enregistrer la configuration"
                )}
              </Button>
            </div>
          </Card>
        </TabsContent>

        {/* Billing */}
        <TabsContent value="billing">
          <Card className="p-4 space-y-6 sm:p-6">
            <h3 className="text-lg font-semibold">Facturation</h3>
            <p className="text-sm text-muted-foreground">
              Historique des factures enregistrées dans la plateforme.
            </p>

            <div>
              <h4 className="font-semibold mb-4">Historique des factures</h4>
              <div className="space-y-3">
                {billingInvoices.length > 0 ? (
                  billingInvoices.map((invoice) => (
                    <div key={invoice.id} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between p-3 bg-muted/30 rounded-lg">
                      <div>
                        <p className="font-medium">{invoice.id}</p>
                        <p className="text-sm text-muted-foreground">{invoice.date}</p>
                      </div>
                      <span className="font-medium">{invoice.amount}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">Aucune facture enregistrée</p>
                )}
              </div>
            </div>
          </Card>
        </TabsContent>

        {/* Notifications */}
        <TabsContent value="notifications">
          <Card className="p-4 space-y-6 sm:p-6">
            <h3 className="text-lg font-semibold">Préférences de Notifications</h3>

            <div className="space-y-6">
              <div>
                <h4 className="font-medium mb-4">Notifications Email</h4>
                <div className="space-y-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-medium">Nouveaux devis</p>
                      <p className="text-sm text-muted-foreground">Recevoir un email pour chaque nouveau devis</p>
                    </div>
                    <Switch
                      checked={parseBool(settings.notificationsQuotes, true)}
                      onCheckedChange={(v) => setBoolField("notificationsQuotes", v)}
                    />
                  </div>
                </div>
              </div>

              <Separator />

              <div>
                <h4 className="font-medium mb-4">Notifications IA</h4>
                <div className="space-y-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-medium">Documents générés</p>
                      <p className="text-sm text-muted-foreground">Notification après chaque génération IA</p>
                    </div>
                    <Switch
                      checked={parseBool(settings.notificationsDocuments, true)}
                      onCheckedChange={(v) => setBoolField("notificationsDocuments", v)}
                    />
                  </div>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-medium">Confiance basse</p>
                      <p className="text-sm text-muted-foreground">Alerte si le score de confiance est faible</p>
                    </div>
                    <Switch
                      checked={parseBool(settings.notificationsLowConfidence, true)}
                      onCheckedChange={(v) => setBoolField("notificationsLowConfidence", v)}
                    />
                  </div>
                </div>
              </div>

              <Separator />

              <div>
                <h4 className="font-medium mb-4">Rapports</h4>
                <div className="space-y-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-medium">Rapport hebdomadaire</p>
                      <p className="text-sm text-muted-foreground">Résumé d'activité chaque lundi</p>
                    </div>
                    <Switch
                      checked={parseBool(settings.notificationsWeeklyReport, true)}
                      onCheckedChange={(v) => setBoolField("notificationsWeeklyReport", v)}
                    />
                  </div>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-medium">Rapport mensuel</p>
                      <p className="text-sm text-muted-foreground">Bilan financier chaque mois</p>
                    </div>
                    <Switch
                      checked={parseBool(settings.notificationsMonthlyReport, true)}
                      onCheckedChange={(v) => setBoolField("notificationsMonthlyReport", v)}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                className="w-full bg-primary hover:bg-primary/90 sm:w-auto"
                disabled={saving === "notifications"}
                onClick={() =>
                  saveSection("notifications", [
                    "notificationsEmail",
                    "notificationsQuotes",
                    "notificationsDocuments",
                    "notificationsLowConfidence",
                    "notificationsWeeklyReport",
                    "notificationsMonthlyReport",
                  ])
                }
              >
                {saving === "notifications" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  "Enregistrer les préférences"
                )}
              </Button>
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
