export interface Product {
  id: string;
  code?: string | null;
  name: string;
  description?: string | null;
  category: string | null;
  price: string | null;
  priceValue?: number | null;
}
