export interface Product {
  id?: string;
  product_name: string;
  category: string;
  brand: string;
  unit: string;
  purchase_price: number;
  selling_price: number;
  stock: number;
  minimum_stock: number;
  gst_percent: number;
  hsn_code: string;
  supplier_name: string;
  location: string;
  status: string;
  created_at?: any;
}

export interface Customer {
  id?: string;
  name: string;
  phone: string;
  address: string;
  gst_number: string;
  outstanding_amount: number;
  created_at?: any;
}

export interface Supplier {
  id?: string;
  name: string;
  phone: string;
  address: string;
  gst_number: string;
  pending_payment: number;
  created_at?: any;
}

export interface SaleItem {
  product_id: string;
  product_name: string;
  quantity: number;
  price: number;
  total: number;
}

export interface Sale {
  id?: string;
  invoice_no: string;
  customer_id: string;
  customer_name: string;
  date: any;
  total_amount: number;
  discount: number;
  gst_amount: number;
  payment_mode: string;
  items: SaleItem[];
  created_at?: any;
  created_by: string;
}

export interface PurchaseItem {
  product_id: string;
  product_name: string;
  quantity: number;
  purchase_price: number;
  total: number;
}

export interface Purchase {
  id?: string;
  supplier_id: string;
  supplier_name: string;
  date: any;
  total_amount: number;
  gst_amount: number;
  items: PurchaseItem[];
  created_at?: any;
  created_by: string;
}

export interface StockHistory {
  id?: string;
  product_id: string;
  type: 'in' | 'out';
  quantity: number;
  date: any;
  remarks: string;
  created_by: string;
}

export interface AppSettings {
  id?: string;
  shop_name: string;
  gst_number: string;
  address: string;
  phone: string;
  invoice_footer: string;
}
