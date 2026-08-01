import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Combobox } from "../ui/combobox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import {
  applyProductCodeImport,
  fetchProducts,
  previewProductCodeImport,
  type ImportPreviewRow,
} from "@/services/productService";
import type { Product } from "@/types/products";

interface ImportProductCodesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
}

interface ParsedRow {
  code: string;
  name: string;
  price: number | null;
}

type RowAction = "assign" | "create" | "skip";

interface RowState extends ParsedRow {
  suggestion: ImportPreviewRow["suggestion"];
  codeOwner: ImportPreviewRow["codeOwner"];
  action: RowAction;
  assignProductId: string;
  createCategory: string;
  createPrice: string;
}

const HIGH_CONFIDENCE = 0.75;

function parseCsv(raw: string): ParsedRow[] {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const splitLine = (line: string) => line.split(",").map((cell) => cell.trim().replace(/^"|"$/g, ""));

  let rows = lines.map(splitLine);
  const [first] = rows;
  if (first && /code/i.test(first[0] ?? "") && /name/i.test(first[1] ?? "")) {
    rows = rows.slice(1);
  }

  return rows
    .filter((cells) => cells.length >= 2 && cells[0] && cells[1])
    .map((cells) => {
      const [code, name, priceRaw] = cells;
      const price = priceRaw !== undefined && priceRaw !== "" ? Number(priceRaw) : null;
      return {
        code: code.trim(),
        name: name.trim(),
        price: price !== null && Number.isFinite(price) ? price : null,
      };
    });
}

export function ImportProductCodesDialog({ open, onOpenChange, onImported }: ImportProductCodesDialogProps) {
  const [step, setStep] = useState<"input" | "review">("input");
  const [csvText, setCsvText] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [rows, setRows] = useState<RowState[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [bulkCategory, setBulkCategory] = useState("");

  useEffect(() => {
    if (!open) {
      setStep("input");
      setCsvText("");
      setRows([]);
      setBulkCategory("");
      return;
    }
    fetchProducts()
      .then((data) => setProducts(data.products))
      .catch(() => setProducts([]));
  }, [open]);

  const productOptions = useMemo(
    () =>
      products.map((product) => ({
        value: product.id,
        label: product.code ? `${product.code} — ${product.name}` : product.name,
        keywords: `${product.code ?? ""} ${product.name}`,
      })),
    [products],
  );

  const handleAnalyze = async () => {
    const parsed = parseCsv(csvText);
    if (parsed.length === 0) {
      toast.error("Aucune ligne valide trouvée. Format attendu : code,name,price");
      return;
    }
    setAnalyzing(true);
    try {
      const preview = await previewProductCodeImport(parsed);
      const merged: RowState[] = parsed.map((row, index) => {
        const match = preview[index];
        const highConfidence = !!match?.suggestion && match.suggestion.score >= HIGH_CONFIDENCE && !match.codeOwner;
        return {
          ...row,
          suggestion: match?.suggestion ?? null,
          codeOwner: match?.codeOwner ?? null,
          action: highConfidence ? "assign" : "skip",
          assignProductId: highConfidence ? match!.suggestion!.productId : "",
          createCategory: "",
          createPrice: row.price != null ? String(row.price) : "",
        };
      });
      setRows(merged);
      setStep("review");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de l'analyse");
    } finally {
      setAnalyzing(false);
    }
  };

  const updateRow = (index: number, patch: Partial<RowState>) => {
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const applyBulkCreate = () => {
    const category = bulkCategory.trim();
    if (!category) {
      toast.error("Renseignez une catégorie avant d'appliquer");
      return;
    }
    let affected = 0;
    setRows((prev) =>
      prev.map((row) => {
        if (row.action !== "skip") return row;
        affected++;
        return { ...row, action: "create", createCategory: category };
      }),
    );
    if (affected === 0) {
      toast.info("Aucune ligne ignorée à créer");
    } else {
      toast.success(`${affected} ligne(s) marquée(s) pour création`);
    }
  };

  const summary = useMemo(() => {
    const assign = rows.filter((r) => r.action === "assign" && r.assignProductId).length;
    const create = rows.filter((r) => r.action === "create" && r.createCategory.trim()).length;
    const skip = rows.length - assign - create;
    return { assign, create, skip };
  }, [rows]);

  const handleSubmit = async () => {
    const assignments = rows
      .filter((r) => r.action === "assign" && r.assignProductId)
      .map((r) => ({ code: r.code, productId: r.assignProductId }));
    const creates = rows
      .filter((r) => r.action === "create" && r.createCategory.trim())
      .map((r) => ({
        code: r.code,
        name: r.name,
        category: r.createCategory.trim(),
        price: r.createPrice.trim() === "" ? null : Number(r.createPrice),
      }));

    if (assignments.length === 0 && creates.length === 0) {
      toast.error("Aucune ligne à importer — associez ou créez au moins un produit");
      return;
    }

    setSubmitting(true);
    try {
      const result = await applyProductCodeImport({ assignments, creates });
      if (result.errors.length > 0) {
        result.errors.forEach((e) => toast.error(`${e.code} : ${e.message}`));
      }
      if (result.assigned > 0 || result.created > 0) {
        toast.success(`${result.assigned} code(s) associé(s), ${result.created} produit(s) créé(s)`);
        onImported();
      }
      if (result.errors.length === 0) {
        onOpenChange(false);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de l'import");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Importer des codes produits</DialogTitle>
        </DialogHeader>

        {step === "input" ? (
          <div className="space-y-3 py-2">
            <p className="text-sm text-muted-foreground">
              Collez un CSV avec les colonnes <code className="rounded bg-muted px-1">code,name,price</code>{" "}
              (le prix peut être vide). Chaque ligne sera comparée aux produits existants par nom pour
              suggérer une association.
            </p>
            <Textarea
              rows={10}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={"code,name,price\nCM1100,CARTE MERE,1650\nRC100,ROULEAU CERCLEUSE,"}
              className="font-mono text-sm"
            />
          </div>
        ) : (
          <div className="space-y-3 py-2">
            <p className="text-sm text-muted-foreground">
              {summary.assign} association(s), {summary.create} création(s), {summary.skip} ignorée(s).
            </p>

            {summary.skip > 0 ? (
              <div className="flex flex-wrap items-end gap-2 rounded-lg border border-dashed border-border p-3">
                <div className="min-w-[200px] flex-1 space-y-1">
                  <Label className="text-xs text-muted-foreground">
                    Créer les {summary.skip} ligne(s) ignorée(s) comme nouveaux produits, catégorie :
                  </Label>
                  <Input
                    value={bulkCategory}
                    onChange={(e) => setBulkCategory(e.target.value)}
                    placeholder="Ex: Pièce détachée"
                  />
                </div>
                <Button type="button" variant="outline" onClick={applyBulkCreate}>
                  Appliquer à toutes les lignes ignorées
                </Button>
              </div>
            ) : null}

            <div className="space-y-3">
              {rows.map((row, index) => (
                <div key={`${row.code}-${index}`} className="space-y-3 rounded-lg border border-border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm">
                      <span className="font-mono font-medium">{row.code}</span>
                      <span className="mx-2 text-muted-foreground">—</span>
                      <span>{row.name}</span>
                      {row.price != null ? (
                        <span className="ml-2 text-muted-foreground">({row.price} MAD)</span>
                      ) : (
                        <span className="ml-2 text-muted-foreground">(prix inconnu)</span>
                      )}
                    </div>
                    <Select
                      value={row.action}
                      onValueChange={(value) => updateRow(index, { action: value as RowAction })}
                    >
                      <SelectTrigger className="w-[220px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="assign">Associer à un produit existant</SelectItem>
                        <SelectItem value="create">Créer un nouveau produit</SelectItem>
                        <SelectItem value="skip">Ignorer</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {row.codeOwner ? (
                    <div className="flex items-start gap-2 rounded-md bg-destructive/10 p-2 text-xs text-destructive">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        Le code « {row.code} » est déjà utilisé par « {row.codeOwner.productName} ». L'associer
                        ici le retirera de ce produit.
                      </span>
                    </div>
                  ) : null}

                  {row.action === "assign" ? (
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Produit</Label>
                      <Combobox
                        options={productOptions}
                        value={row.assignProductId}
                        onChange={(value) => updateRow(index, { assignProductId: value })}
                        placeholder="Sélectionner un produit"
                        searchPlaceholder="Rechercher par code ou nom..."
                        emptyText="Aucun produit trouvé."
                      />
                      {row.suggestion ? (
                        <p className="text-xs text-muted-foreground">
                          Suggestion : « {row.suggestion.productName} »
                          {row.suggestion.productCode ? ` (code actuel : ${row.suggestion.productCode})` : ""}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {row.action === "create" ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Catégorie *</Label>
                        <Input
                          value={row.createCategory}
                          onChange={(e) => updateRow(index, { createCategory: e.target.value })}
                          placeholder="Ex: Pièce détachée"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Prix (MAD)</Label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={row.createPrice}
                          onChange={(e) => updateRow(index, { createPrice: e.target.value })}
                          placeholder="Laisser vide si inconnu"
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        )}

        <DialogFooter>
          {step === "input" ? (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Annuler
              </Button>
              <Button
                className="bg-primary hover:bg-primary/90"
                onClick={() => void handleAnalyze()}
                disabled={analyzing || !csvText.trim()}
              >
                {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : "Analyser"}
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => setStep("input")} disabled={submitting}>
                Retour
              </Button>
              <Button
                className="bg-primary hover:bg-primary/90"
                onClick={() => void handleSubmit()}
                disabled={submitting || summary.assign + summary.create === 0}
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Importer"}
              </Button>
            </>
          )}
        </DialogFooter>
        {step === "review" && summary.assign + summary.create === 0 ? (
          <p className="text-right text-xs text-muted-foreground">
            Associez, créez, ou utilisez « Appliquer à toutes les lignes ignorées » ci-dessus avant d'importer.
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
