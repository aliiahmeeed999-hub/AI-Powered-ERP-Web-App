import { useEffect, useState } from "react";
import { Building, Users, Shield, Sparkles, CreditCard, Bell, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Card } from "../components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Button } from "../components/ui/button";
import { Switch } from "../components/ui/switch";
import { Separator } from "../components/ui/separator";
import { fetchSettings, updateSettings, fetchUsers, inviteUser } from "@/services/platformService";
import { fetchInvoices } from "@/services/documentService";

const defaultSettings: Record<string, string> = {
  companyName: "INFO JOB SERVICE",
  companyLegalName: "Info Job Service SARL",
  companyIce: "",
  companyRc: "",
  companyAddress: "123 Boulevard Mohammed V",
  companyCity: "Casablanca",
  companyPhone: "+212 5 22 00 00 00",
  companyEmail: "contact@infojob.ma",
  aiEnabled: "true",
  aiAutoValidation: "true",
  aiConfidenceThreshold: "85",
  aiEmailProcessing: "true",
  aiVoiceProcessing: "true",
  aiMachineLearning: "true",
  notificationsQuotes: "true",
  notificationsPayments: "true",
  notificationsOverdue: "true",
  notificationsDocuments: "true",
  notificationsLowConfidence: "true",
  notificationsWeeklyReport: "true",
  notificationsMonthlyReport: "true",
  notificationsEmail: "true",
  billingPlan: "Enterprise",
  billingAmount: "2990",
  billingCardLast4: "4242",
};

function parseBool(value: string | undefined, fallback = false) {
  if (value === undefined) return fallback;
  return value === "true";
}

export function Settings() {
  const [settings, setSettings] = useState<Record<string, string>>(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [users, setUsers] = useState<Array<{ id: string; name: string; email: string; role: string; status: string }>>([]);
  const [roles, setRoles] = useState<Array<{ role: string; permissions: string[] }>>([]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({ name: "", email: "", password: "" });
  const [paidInvoices, setPaidInvoices] = useState<Array<{ id: string; date: string; amount: string }>>([]);

  useEffect(() => {
    Promise.all([fetchSettings(), fetchUsers(), fetchInvoices()])
      .then(([settingsData, usersData, invoices]) => {
        setSettings({ ...defaultSettings, ...settingsData });
        setUsers(usersData.users);
        setRoles(usersData.roles);
        setPaidInvoices(
          invoices.filter((i) => i.status === "Payée").map((i) => ({ id: i.id, date: i.date, amount: i.amount })),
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

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center p-6">
        <Loader2 className="h-8 w-8 animate-spin text-[#6D5DFC]" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-5">
      {/* Settings Tabs */}
      <Tabs defaultValue="company" className="space-y-6">
        <TabsList>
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

        {/* Company Settings */}
        <TabsContent value="company">
          <Card className="p-6 space-y-6">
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
              </div>
            </div>

            <Separator />

            <div>
              <h3 className="text-lg font-semibold mb-4">Logo & Branding</h3>
              <div className="flex items-center gap-6">
                <div className="w-16 h-16 rounded-lg bg-gradient-to-br from-[#6D5DFC] to-[#8B5CF6] flex items-center justify-center">
                  <Sparkles className="w-8 h-8 text-white" />
                </div>
                <div className="space-y-2">
                  <Button variant="outline">Télécharger un logo</Button>
                  <p className="text-sm text-muted-foreground">PNG, JPG jusqu'à 2MB</p>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                className="bg-[#6D5DFC] hover:bg-[#6D5DFC]/90"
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
          <Card className="p-6 space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Gestion des Utilisateurs</h3>
              <Button className="bg-[#6D5DFC] hover:bg-[#6D5DFC]/90" onClick={() => setInviteOpen(true)}>
                Inviter un utilisateur
              </Button>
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
                <div key={user.id} className="flex items-center justify-between p-4 border border-border rounded-lg">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-[#6D5DFC] text-white flex items-center justify-center font-medium">
                      {user.name.charAt(0)}
                    </div>
                    <div>
                      <p className="font-medium">{user.name}</p>
                      <p className="text-sm text-muted-foreground">{user.email}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-sm">{user.role}</span>
                    <span className="text-sm text-[#10B981]">{user.status}</span>
                    <Button variant="outline" size="sm">Modifier</Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </TabsContent>

        {/* Permissions */}
        <TabsContent value="permissions">
          <Card className="p-6 space-y-6">
            <h3 className="text-lg font-semibold">Rôles & Permissions</h3>

            <div className="space-y-6">
              {roles.map((roleData, index) => (
                <div key={index} className="border border-border rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-semibold">{roleData.role}</h4>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {roleData.permissions.map((permission, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1 bg-[#6D5DFC]/10 text-[#6D5DFC] text-sm rounded-full"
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
          <Card className="p-6 space-y-6">
            <h3 className="text-lg font-semibold">Configuration de l'Intelligence Artificielle</h3>

            <div className="space-y-6">
              <div className="flex items-center justify-between">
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

              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Auto-validation</p>
                  <p className="text-sm text-muted-foreground">
                    Valider automatiquement les documents avec un score ≥ 95%
                  </p>
                </div>
                <Switch
                  checked={parseBool(settings.aiAutoValidation, true)}
                  onCheckedChange={(v) => setBoolField("aiAutoValidation", v)}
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

              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Traitement des emails</p>
                  <p className="text-sm text-muted-foreground">
                    Analyser automatiquement les emails entrants
                  </p>
                </div>
                <Switch
                  checked={parseBool(settings.aiEmailProcessing, true)}
                  onCheckedChange={(v) => setBoolField("aiEmailProcessing", v)}
                />
              </div>

              <Separator />

              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Reconnaissance vocale</p>
                  <p className="text-sm text-muted-foreground">
                    Activer la transcription des notes vocales
                  </p>
                </div>
                <Switch
                  checked={parseBool(settings.aiVoiceProcessing, true)}
                  onCheckedChange={(v) => setBoolField("aiVoiceProcessing", v)}
                />
              </div>

              <Separator />

              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Apprentissage automatique</p>
                  <p className="text-sm text-muted-foreground">
                    Améliorer la précision avec vos données historiques
                  </p>
                </div>
                <Switch
                  checked={parseBool(settings.aiMachineLearning, true)}
                  onCheckedChange={(v) => setBoolField("aiMachineLearning", v)}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                className="bg-[#6D5DFC] hover:bg-[#6D5DFC]/90"
                disabled={saving === "ai"}
                onClick={() =>
                  saveSection("ai", [
                    "aiEnabled",
                    "aiAutoValidation",
                    "aiConfidenceThreshold",
                    "aiEmailProcessing",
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
          <Card className="p-6 space-y-6">
            <h3 className="text-lg font-semibold">Facturation & Abonnement</h3>

            <div className="p-6 bg-gradient-to-br from-[#6D5DFC]/10 to-[#8B5CF6]/10 rounded-lg border border-[#6D5DFC]/20">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h4 className="text-xl font-semibold">Plan {settings.billingPlan}</h4>
                  <p className="text-sm text-muted-foreground">Utilisation illimitée</p>
                </div>
                <div className="text-right">
                    <p className="text-2xl font-semibold">{Number(settings.billingAmount).toLocaleString("fr-FR")} MAD</p>
                  <p className="text-sm text-muted-foreground">/mois</p>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <p className="text-sm">Prochain renouvellement: 15 Juillet 2026</p>
                <Button variant="outline">Changer de plan</Button>
              </div>
            </div>

            <Separator />

            <div>
              <h4 className="font-semibold mb-4">Méthode de paiement</h4>
              <div className="flex items-center justify-between p-4 border border-border rounded-lg">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-8 bg-gradient-to-br from-[#6D5DFC] to-[#8B5CF6] rounded flex items-center justify-center text-white text-xs font-bold">
                    VISA
                  </div>
                  <div>
                    <p className="font-medium">•••• •••• •••• {settings.billingCardLast4}</p>
                    <p className="text-sm text-muted-foreground">Expire 12/27</p>
                  </div>
                </div>
                <Button variant="outline" size="sm">Modifier</Button>
              </div>
            </div>

            <Separator />

            <div>
              <h4 className="font-semibold mb-4">Historique des paiements</h4>
              <div className="space-y-3">
                {paidInvoices.length > 0 ? (
                  paidInvoices.map((payment) => (
                    <div key={payment.id} className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                      <div>
                        <p className="font-medium">{payment.date}</p>
                        <p className="text-sm text-muted-foreground">Plan {settings.billingPlan}</p>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="font-medium">{payment.amount}</span>
                        <span className="text-sm text-[#10B981]">Payé</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">Aucun paiement enregistré</p>
                )}
              </div>
            </div>
          </Card>
        </TabsContent>

        {/* Notifications */}
        <TabsContent value="notifications">
          <Card className="p-6 space-y-6">
            <h3 className="text-lg font-semibold">Préférences de Notifications</h3>

            <div className="space-y-6">
              <div>
                <h4 className="font-medium mb-4">Notifications Email</h4>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium">Nouveaux devis</p>
                      <p className="text-sm text-muted-foreground">Recevoir un email pour chaque nouveau devis</p>
                    </div>
                    <Switch
                      checked={parseBool(settings.notificationsQuotes, true)}
                      onCheckedChange={(v) => setBoolField("notificationsQuotes", v)}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium">Factures payées</p>
                      <p className="text-sm text-muted-foreground">Notification de paiement reçu</p>
                    </div>
                    <Switch
                      checked={parseBool(settings.notificationsPayments, true)}
                      onCheckedChange={(v) => setBoolField("notificationsPayments", v)}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium">Factures en retard</p>
                      <p className="text-sm text-muted-foreground">Alerte pour les impayés</p>
                    </div>
                    <Switch
                      checked={parseBool(settings.notificationsOverdue, true)}
                      onCheckedChange={(v) => setBoolField("notificationsOverdue", v)}
                    />
                  </div>
                </div>
              </div>

              <Separator />

              <div>
                <h4 className="font-medium mb-4">Notifications IA</h4>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium">Documents générés</p>
                      <p className="text-sm text-muted-foreground">Notification après chaque génération IA</p>
                    </div>
                    <Switch
                      checked={parseBool(settings.notificationsDocuments, true)}
                      onCheckedChange={(v) => setBoolField("notificationsDocuments", v)}
                    />
                  </div>
                  <div className="flex items-center justify-between">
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
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium">Rapport hebdomadaire</p>
                      <p className="text-sm text-muted-foreground">Résumé d'activité chaque lundi</p>
                    </div>
                    <Switch
                      checked={parseBool(settings.notificationsWeeklyReport, true)}
                      onCheckedChange={(v) => setBoolField("notificationsWeeklyReport", v)}
                    />
                  </div>
                  <div className="flex items-center justify-between">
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
                className="bg-[#6D5DFC] hover:bg-[#6D5DFC]/90"
                disabled={saving === "notifications"}
                onClick={() =>
                  saveSection("notifications", [
                    "notificationsEmail",
                    "notificationsQuotes",
                    "notificationsPayments",
                    "notificationsOverdue",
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
