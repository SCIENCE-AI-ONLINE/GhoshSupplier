import { useState, useEffect } from 'react';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Product } from '../types';

export function Inventory() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const q = query(collection(db, 'products'), orderBy('stock', 'asc'));
        const snapshot = await getDocs(q);
        setProducts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    };
    fetchProducts();
  }, []);

  const lowStockProducts = products.filter(p => p.stock <= p.minimum_stock);
  const outOfStockProducts = products.filter(p => p.stock === 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Inventory Report</h2>
        <p className="text-slate-500">Stock alerts and overview</p>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-orange-200 shadow-sm overflow-hidden bg-orange-50/30">
          <div className="p-4 bg-orange-50/50 border-b border-orange-100">
            <h3 className="font-bold text-orange-700">Low & Out of Stock Alerts</h3>
          </div>
          <div className="p-4">
            {lowStockProducts.length === 0 ? (
              <p className="text-slate-500 text-sm">No low stock items.</p>
            ) : (
              <ul className="space-y-3">
                {lowStockProducts.map(p => (
                  <li key={p.id} className="flex justify-between items-center text-sm">
                    <span className="text-slate-700 font-medium">{p.product_name}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${p.stock === 0 ? 'bg-red-100 text-red-700' : 'bg-orange-100 text-orange-700'}`}>
                      {p.stock} / {p.minimum_stock}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-100 bg-slate-50">
            <h3 className="font-bold text-slate-800">Stock Valuation Summary</h3>
          </div>
          <div className="p-5 space-y-4">
            <div className="flex justify-between text-sm">
              <span className="text-slate-500 font-medium">Total Products</span>
              <span className="text-slate-900 font-bold">{products.length}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-500 font-medium">Out of Stock</span>
              <span className="text-red-600 font-bold">{outOfStockProducts.length}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-500 font-medium">Total Valuation (Purchase Price)</span>
              <span className="text-slate-900 font-bold">
                ₹{products.reduce((acc, p) => acc + (p.stock * p.purchase_price), 0).toFixed(2)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
