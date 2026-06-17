export interface Client {
  id: string;
  name: string;
  company: string;
  phone?: string;
  email?: string;
  city?: string;
  address?: string;
  status: string;
  revenue: string;
  revenueValue?: number;
}
