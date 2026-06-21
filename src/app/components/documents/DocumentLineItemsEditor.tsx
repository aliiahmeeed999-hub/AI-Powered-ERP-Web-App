import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import {
  computeLineItemTotal,
  createEmptyLineItem,
  type DocumentLineItemInput,
} from "@/types/lineItems";
import { fetchProducts } from "@/services/productService";
import type { Product } from "@/types/products";

interface DocumentLineItemsEditorProps {
  items: DocumentLineItemInput[];
  onChange: (items: DocumentLineItemInput[]) => void;
  disabled?: boolean;
  showCatalog?: boolean;
  hidePrices?: boolean;
}

function withComputedTotals(items: DocumentLineItemInput[]): DocumentLineItemInput[] {
  return items.map((item) => ({
    ...item,
    total: computeLineItemTotal(item.quantity || 0, item.unitPrice || 0),
  }));
}

export function DocumentLineItemsEditor({
  items,
  onChange,
  disabled = false,
  showCatalog = true,
  hidePrices = false,
}: DocumentLineItemsEditorProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [catalogValue, setCatalogValue] = useState("");

  useEffect(() => {
    if (!showCatalog) return;
    fetchProducts()
      .then((data) => setProducts(data.products))
      .catch(() => setProducts([]));
  }, [showCatalog]);

  const totalHT = useMemo(
    () => items.reduce((sum, item) => sum + (item.total || 0), 0),
    [items],
  );

  const updateItem = (index: number, patch: Partial<DocumentLineItemInput>) => {
    const next = items.map((item, i) => {
      if (i !== index) return item;
      const updated = { ...item, ...patch };
      return {
        ...updated,
        total: computeLineItemTotal(updated.quantity || 0, updated.unitPrice || 0),
      };
    });
    onChange(next);
  };

  const addItem = () => {
    onChange([...items, createEmptyLineItem()]);
  };

  const removeItem = (index: number) => {
    if (items.length <= 1) return;
    onChange(items.filter((_, i) => i !== index));
  };

  const addFromCatalog = (productId: string) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    const unitPrice = product.priceValue ?? 0;
    onChange([
      ...items,
      {
        description: product.name,
        quantity: 1,
        unitPrice,
        total: unitPrice,
        productId: product.id,
      },
    ]);
    setCatalogValue("");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Label>Articles / Services</Label>
        {!hidePrices ? (
          <div className="text-sm font-medium text-primary">
            Total HT: {totalHT.toLocaleString("fr-FR")} MAD
          </div>
        ) : null}
      </div>

      <div className="space-y-3">
        {items.map((item, index) => (
          <div
            key={`${index}-${item.productId ?? "custom"}`}
            className={`grid gap-3 rounded-lg border border-border p-3 ${
              hidePrices ? "md:grid-cols-[2fr_1fr_auto]" : "md:grid-cols-[2fr_1fr_1fr_auto]"
            }`}
          >
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Description</Label>
              <Input
                value={item.description}
                onChange={(e) => updateItem(index, { description: e.target.value })}
                placeholder="Nom du service ou produit"
                disabled={disabled}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Qté</Label>
              <Input
                type="number"
                min={0.01}
                step="0.01"
                value={item.quantity}
                onChange={(e) => updateItem(index, { quantity: Number(e.target.value) })}
                disabled={disabled}
              />
            </div>
            {!hidePrices ? (
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Prix unit. HT</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={item.unitPrice}
                  onChange={(e) => updateItem(index, { unitPrice: Number(e.target.value) })}
                  disabled={disabled}
                />
              </div>
            ) : null}
            <div className="flex items-end gap-2">
              {!hidePrices ? (
                <div className="min-w-[88px] pb-2 text-sm font-medium">
                  {(item.total || 0).toLocaleString("fr-FR")} MAD
                </div>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => removeItem(index)}
                disabled={disabled || items.length <= 1}
                aria-label="Supprimer la ligne"
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={addItem} disabled={disabled}>
          <Plus className="mr-2 h-4 w-4" />
          Ajouter une ligne
        </Button>

        {showCatalog && products.length > 0 && (
          <Select value={catalogValue} onValueChange={addFromCatalog} disabled={disabled}>
            <SelectTrigger className="w-full sm:w-[240px]">
              <SelectValue placeholder="Ajouter depuis le catalogue" />
            </SelectTrigger>
            <SelectContent>
              {products.map((product) => (
                <SelectItem key={product.id} value={product.id}>
                  {product.name}
                  {product.description ? ` — ${product.description}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
    </div>
  );
}

export function ensureLineItems(items?: DocumentLineItemInput[]): DocumentLineItemInput[] {
  if (!items?.length) return [createEmptyLineItem()];
  return withComputedTotals(items);
}
