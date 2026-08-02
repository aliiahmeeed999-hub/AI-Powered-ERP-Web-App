import { useCallback, useEffect, useState } from "react";
import { Search, Plus, Package, Loader2, RefreshCw, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Label } from "../components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../components/ui/alert-dialog";
import { ClientRowActions } from "../components/clients/ClientRowActions";
import { MobileRecordCard, MobileRecordRow } from "../components/ui/mobile-record-card";
import { ImportProductCodesDialog } from "../components/products/ImportProductCodesDialog";
import {
  createProduct,
  deleteProduct,
  fetchProducts,
  syncCatalogFromFile,
  updateProduct,
} from "@/services/productService";
import type { Product } from "@/types/products";

const emptyForm = {
  code: "",
  name: "",
  description: "",
  category: "",
  price: "",
};

export function Products() {
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [stats, setStats] = useState({ total: 0, categories: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Product | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadProducts = useCallback(async (search?: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchProducts(search || undefined);
      setProducts(data.products);
      setStats(data.stats);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erreur lors du chargement";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts(debouncedSearch);
  }, [debouncedSearch, loadProducts]);

  const openCreate = () => {
    setEditTarget(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const openEdit = (product: Product) => {
    setEditTarget(product);
    setForm({
      code: product.code ?? "",
      name: product.name,
      description: product.description ?? "",
      category: product.category ?? "",
      price: product.priceValue != null ? String(product.priceValue) : "",
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    const priceValue = form.price.trim() === "" ? null : parseFloat(form.price);
    if (!form.name.trim() || (priceValue !== null && Number.isNaN(priceValue))) {
      const message = "Nom requis, prix invalide";
      setError(message);
      toast.error(message);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        code: form.code.trim() || undefined,
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        category: form.category.trim() || undefined,
        priceValue,
      };

      if (editTarget) {
        await updateProduct(editTarget.id, payload);
        toast.success(`Produit « ${payload.name} » mis à jour`);
      } else {
        await createProduct(payload);
        toast.success(`Produit « ${payload.name} » créé`);
      }

      setDialogOpen(false);
      setEditTarget(null);
      setForm(emptyForm);
      await loadProducts(debouncedSearch);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erreur lors de l'enregistrement";
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSyncCatalog = async () => {
    setSyncing(true);
    setError(null);
    try {
      const data = await syncCatalogFromFile();
      setProducts(data.products);
      setStats(data.stats);
      toast.success(`${data.stats.total} produit(s) chargé(s) depuis le catalogue`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erreur de synchronisation";
      setError(message);
      toast.error(message);
    } finally {
      setSyncing(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteProduct(deleteTarget.id);
      toast.success(`Produit « ${deleteTarget.name} » supprimé`);
      setDeleteTarget(null);
      await loadProducts(debouncedSearch);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erreur lors de la suppression";
      setError(message);
      toast.error(message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="erp-page">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">
            {loading ? "Chargement..." : `${stats.total} produit(s) · ${stats.categories} catégorie(s)`}
          </p>
          <p className="mt-1 text-xs text-muted-foreground/80">
            Catalogue éditable dans <code className="rounded bg-muted px-1">prisma/data/catalog.json</code>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <Upload className="w-4 h-4 mr-2" />
            Importer codes produits
          </Button>
          <Button
            variant="outline"
            onClick={() => void handleSyncCatalog()}
            disabled={syncing || loading}
          >
            {syncing ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4 mr-2" />
            )}
            Synchroniser catalogue
          </Button>
          <Button className="bg-primary hover:bg-primary/90" onClick={openCreate}>
            <Plus className="w-5 h-5 mr-2" />
            Nouveau Produit
          </Button>
        </div>
      </div>

      <ImportProductCodesDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onImported={() => void loadProducts(debouncedSearch)}
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="p-5">
          <p className="text-sm font-medium text-muted-foreground">Total Produits</p>
          <p className="mt-1 text-3xl font-semibold text-foreground">{stats.total}</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm font-medium text-muted-foreground">Catégories</p>
          <p className="mt-1 text-3xl font-semibold text-foreground">{stats.categories}</p>
        </Card>
      </div>

      {error && (
        <Card className="erp-alert-error">{error}</Card>
      )}

      <Card className="p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Rechercher un produit ou service..."
            className="pl-9 bg-input-background"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="flex h-48 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : products.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center gap-3 px-6 text-center">
            <Package className="h-10 w-10 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">Aucun produit trouvé</p>
            <Button variant="outline" size="sm" onClick={() => void handleSyncCatalog()} disabled={syncing}>
              Charger depuis catalog.json
            </Button>
          </div>
        ) : (
          <>
            <div className="erp-table-scroll hidden md:block">
            <Table className="min-w-[720px]">
              <TableHeader>
                <TableRow className="hover:bg-muted/40">
                  <TableHead className="erp-table-head-cell">Produit / Service</TableHead>
                  <TableHead className="erp-table-head-cell">Code</TableHead>
                  <TableHead className="erp-table-head-cell min-w-[280px]">Description</TableHead>
                  <TableHead className="erp-table-head-cell">Catégorie</TableHead>
                  <TableHead className="erp-table-head-cell">Prix HT</TableHead>
                  <TableHead className="erp-table-head-cell text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map((product) => (
                  <TableRow key={product.id}>
                    <TableCell className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                          <Package className="h-5 w-5 text-primary" />
                        </div>
                        <span className="font-medium">{product.name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-sm text-muted-foreground">
                      {product.code || "—"}
                    </TableCell>
                    <TableCell className="max-w-md px-4 py-3 text-sm leading-relaxed whitespace-normal text-muted-foreground">
                      {product.description || "—"}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      {product.category ? (
                        <Badge variant="outline">{product.category}</Badge>
                      ) : (
                        <span className="text-sm text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="px-4 py-3 font-semibold">{product.price ?? "—"}</TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <ClientRowActions
                        label={`Actions pour ${product.name}`}
                        onEdit={() => openEdit(product)}
                        onDelete={() => setDeleteTarget(product)}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
            <div className="space-y-3 p-4 md:hidden">
              {products.map((product) => (
                <MobileRecordCard key={product.id}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                        <Package className="h-5 w-5 text-primary" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold">{product.name}</p>
                        {product.category ? (
                          <Badge variant="outline" className="mt-1">{product.category}</Badge>
                        ) : null}
                      </div>
                    </div>
                    <ClientRowActions
                      label={`Actions pour ${product.name}`}
                      onEdit={() => openEdit(product)}
                      onDelete={() => setDeleteTarget(product)}
                    />
                  </div>
                  {product.description ? (
                    <p className="mt-2 text-sm text-muted-foreground line-clamp-3">{product.description}</p>
                  ) : null}
                  <div className="mt-3 space-y-2 border-t border-border pt-3">
                    {product.code ? <MobileRecordRow label="Code" value={product.code} /> : null}
                    <MobileRecordRow label="Prix HT" value={product.price ?? "—"} />
                  </div>
                </MobileRecordCard>
              ))}
            </div>
          </>
        )}
      </Card>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editTarget ? "Modifier Produit" : "Nouveau Produit"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="product-code">Code</Label>
              <Input
                id="product-code"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="Ex: CM1100"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-name">Nom *</Label>
              <Input
                id="product-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-description">Description</Label>
              <Input
                id="product-description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Description du produit ou service"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-category">Catégorie</Label>
              <Input
                id="product-category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder="Laisser vide si sans catégorie"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-price">Prix (MAD)</Label>
              <Input
                id="product-price"
                type="number"
                min="0"
                step="0.01"
                placeholder="Laisser vide si prix inconnu"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={submitting}>
              Annuler
            </Button>
            <Button
              className="bg-primary hover:bg-primary/90"
              onClick={() => void handleSave()}
              disabled={submitting}
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : editTarget ? (
                "Enregistrer"
              ) : (
                "Créer"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && !deleting && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer le produit</AlertDialogTitle>
            <AlertDialogDescription>
              Êtes-vous sûr de vouloir supprimer {deleteTarget?.name} ? Cette action est
              irréversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                void handleDelete();
              }}
              disabled={deleting}
            >
              {deleting ? "Suppression..." : "Supprimer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
