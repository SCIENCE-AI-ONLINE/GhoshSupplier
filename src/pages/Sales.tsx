import { useState, useEffect } from 'react';
import { collection, addDoc, getDocs, updateDoc, doc, query, orderBy, Timestamp, runTransaction } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Product, Customer, Sale, SaleItem } from '../types';
import { Plus, Search, Trash2, Printer, CheckCircle } from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export function Sales() {
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [saleItems, setSaleItems] = useState<SaleItem[]>([]);
  const [selectedProduct, setSelectedProduct] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [price, setPrice] = useState(0);
  
  const [selectedCustomer, setSelectedCustomer] = useState('');
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [discount, setDiscount] = useState(0);
  const [amountPaid, setAmountPaid] = useState<number | ''>('');
  const [billNo, setBillNo] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [completedSale, setCompletedSale] = useState<any>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const prodSnap = await getDocs(collection(db, 'products'));
        setProducts(prodSnap.docs.map(d => ({ id: d.id, ...d.data() } as Product)));
        
        const custSnap = await getDocs(collection(db, 'customers'));
        setCustomers(custSnap.docs.map(d => ({ id: d.id, ...d.data() } as Customer)));
        
        // Generate Bill No
        const today = new Date();
        const dateStr = `${today.getFullYear()}${(today.getMonth()+1).toString().padStart(2, '0')}${today.getDate().toString().padStart(2, '0')}`;
        const randomNum = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
        setBillNo(`INV-${dateStr}-${randomNum}`);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [isSuccess]);

  const handleProductSelect = (id: string) => {
    setSelectedProduct(id);
    const prod = products.find(p => p.id === id);
    if (prod) {
      setPrice(prod.selling_price);
    }
  };

  const addItem = () => {
    if (!selectedProduct || quantity <= 0 || price <= 0) return;
    
    const prod = products.find(p => p.id === selectedProduct);
    if (!prod) return;
    
    // Check stock
    if (prod.stock < quantity) {
      alert(`Warning: Only ${prod.stock} ${prod.unit} available in stock!`);
    }

    const newItem: SaleItem = {
      product_id: prod.id!,
      product_name: prod.product_name,
      quantity,
      price,
      total: quantity * price
    };
    
    setSaleItems([...saleItems, newItem]);
    setSelectedProduct('');
    setQuantity(1);
    setPrice(0);
  };

  const removeItem = (index: number) => {
    setSaleItems(saleItems.filter((_, i) => i !== index));
  };

  const subTotal = saleItems.reduce((sum, item) => sum + item.total, 0);
  const gstAmount = subTotal * 0.18; // 18% generic GST for example
  const grandTotal = subTotal + gstAmount - discount;

  const handleSaveSale = async () => {
    if (saleItems.length === 0) {
      alert('Please add items to the bill');
      return;
    }

    const currentPaid = amountPaid === '' ? grandTotal : amountPaid;
    const currentOutstanding = grandTotal - currentPaid;

    if (currentOutstanding > 0 && !selectedCustomer) {
      alert('Please select a customer for credit/outstanding sales');
      return;
    }
    
    try {
      setLoading(true);
      
      const custName = selectedCustomer ? customers.find(c => c.id === selectedCustomer)?.name || 'Walk-in Customer' : 'Walk-in Customer';
      
      const newSale: Sale = {
        invoice_no: billNo,
        customer_id: selectedCustomer || 'walk-in',
        customer_name: custName,
        date: Timestamp.now(),
        total_amount: grandTotal,
        discount,
        gst_amount: gstAmount,
        payment_mode: paymentMode,
        items: saleItems,
        created_by: 'admin' // would be from auth
      };

      // We should use a transaction to update stock and add sale, but for simplicity we'll do sequential here
      const saleRef = await addDoc(collection(db, 'sales'), {
        ...newSale,
        amount_paid: currentPaid,
        outstanding_amount: currentOutstanding,
        created_at: Timestamp.now()
      });

      // Update customer outstanding if any
      if (selectedCustomer && currentOutstanding > 0) {
        const cust = customers.find(c => c.id === selectedCustomer);
        if (cust) {
          const custRef = doc(db, 'customers', selectedCustomer);
          await updateDoc(custRef, {
            outstanding_amount: (Number(cust.outstanding_amount) || 0) + currentOutstanding
          });
        }
      }
      
      // Update stock
      for (const item of saleItems) {
        const prod = products.find(p => p.id === item.product_id);
        if (prod) {
          const prodRef = doc(db, 'products', item.product_id);
          await updateDoc(prodRef, {
            stock: prod.stock - item.quantity
          });
          
          await addDoc(collection(db, 'stock_history'), {
            product_id: item.product_id,
            type: 'out',
            quantity: item.quantity,
            date: Timestamp.now(),
            remarks: `Sale ${billNo}`,
            created_by: 'admin'
          });
        }
      }
      
      setCompletedSale({
        billNo,
        saleItems,
        subTotal,
        gstAmount,
        discount,
        grandTotal,
        selectedCustomer,
      });
      setIsSuccess(true);
      setSaleItems([]);
      setDiscount(0);
      setSelectedCustomer('');
      
    } catch (err) {
      console.error(err);
      alert('Error saving sale');
    } finally {
      setLoading(false);
    }
  };

  const generatePDF = () => {
    const data = completedSale || {
      billNo,
      saleItems,
      subTotal,
      gstAmount,
      discount,
      grandTotal,
      selectedCustomer,
    };

    const doc = new jsPDF();
    doc.setFontSize(20);
    doc.text('GHOSH SUPPLIER', 105, 20, { align: 'center' });
    doc.setFontSize(12);
    doc.text('TAX INVOICE', 105, 28, { align: 'center' });
    
    doc.setFontSize(10);
    doc.text(`Invoice No: ${data.billNo}`, 14, 40);
    doc.text(`Date: ${new Date().toLocaleDateString()}`, 140, 40);
    
    const custName = data.selectedCustomer ? customers.find(c => c.id === data.selectedCustomer)?.name || 'Walk-in Customer' : 'Walk-in Customer';
    doc.text(`Customer: ${custName}`, 14, 50);
    
    const tableData = data.saleItems.map((item: any, i: number) => [
      i + 1,
      item.product_name,
      item.quantity,
      item.price.toFixed(2),
      item.total.toFixed(2)
    ]);
    
    autoTable(doc, {
      startY: 60,
      head: [['#', 'Item', 'Qty', 'Rate', 'Total']],
      body: tableData,
      theme: 'grid',
    });
    
    const finalY = (doc as any).lastAutoTable?.finalY || 60;
    doc.text(`Subtotal: ${data.subTotal.toFixed(2)}`, 140, finalY + 10);
    doc.text(`GST (18%): ${data.gstAmount.toFixed(2)}`, 140, finalY + 16);
    doc.text(`Discount: ${data.discount.toFixed(2)}`, 140, finalY + 22);
    doc.setFont('helvetica', 'bold');
    doc.text(`Grand Total: ${data.grandTotal.toFixed(2)}`, 140, finalY + 30);
    
    doc.save(`${data.billNo}.pdf`);
  };

  if (isSuccess) {
    return (
      <div className="flex flex-col items-center justify-center h-[70vh] space-y-6">
        <CheckCircle className="w-24 h-24 text-emerald-500" />
        <h2 className="text-3xl font-bold text-slate-900">Sale Completed Successfully</h2>
        <p className="text-slate-500">Invoice {completedSale?.billNo} has been saved.</p>
        <div className="flex gap-4 mt-8">
          <button onClick={() => {generatePDF();}} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg font-bold transition-colors shadow-sm shadow-blue-200">
            <Printer className="w-5 h-5" /> Print / Download PDF
          </button>
          <button onClick={() => { setIsSuccess(false); setCompletedSale(null); }} className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-6 py-3 rounded-lg font-bold transition-colors">
            New Sale
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Daily Sales Entry</h2>
        <p className="text-slate-500">Create new invoice</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
            <h3 className="font-bold text-slate-800 mb-4">Add Items</h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Product</label>
                <select 
                  value={selectedProduct} 
                  onChange={(e) => handleProductSelect(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="">Select product...</option>
                  {products.map(p => (
                    <option key={p.id} value={p.id}>{p.product_name} (Stk: {p.stock})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Qty</label>
                <input 
                  type="number" min="1" 
                  value={quantity} 
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500" 
                />
              </div>
              <button 
                onClick={addItem}
                className="w-full flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg text-sm font-bold transition-colors h-[38px]"
              >
                <Plus className="w-4 h-4" /> Add
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden min-h-[300px]">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-100/50">
                <tr className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                  <th className="px-4 py-3">Item Name</th>
                  <th className="px-4 py-3">Qty</th>
                  <th className="px-4 py-3">Rate</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3 text-right"></th>
                </tr>
              </thead>
              <tbody className="text-sm text-slate-700">
                {saleItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-slate-400">No items added to bill.</td>
                  </tr>
                ) : (
                  saleItems.map((item, i) => (
                    <tr key={i} className="border-b border-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">{item.product_name}</td>
                      <td className="px-4 py-3">{item.quantity}</td>
                      <td className="px-4 py-3">₹{item.price.toFixed(2)}</td>
                      <td className="px-4 py-3 font-bold text-slate-900">₹{item.total.toFixed(2)}</td>
                      <td className="px-4 py-3 text-right">
                        <button onClick={() => removeItem(i)} className="text-slate-400 hover:text-red-500 transition-colors">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
            <h3 className="font-bold text-slate-800 mb-4">Bill Details</h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Bill Number</label>
                <input type="text" readOnly value={billNo} className="w-full bg-slate-50 border border-slate-200 text-slate-500 rounded-lg px-3 py-2 text-sm font-medium cursor-not-allowed" />
              </div>
              
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Customer</label>
                <select 
                  value={selectedCustomer} 
                  onChange={(e) => setSelectedCustomer(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="">Walk-in Customer</option>
                  {customers.map(c => (
                    <option key={c.id} value={c.id}>{c.name} - {c.phone}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Payment Mode</label>
                <select 
                  value={paymentMode} 
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Card">Card</option>
                  <option value="Credit">Credit</option>
                </select>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 bg-slate-50/50">
            <div className="space-y-3 mb-6">
              <div className="flex justify-between text-sm text-slate-600">
                <span>Subtotal</span>
                <span className="font-medium">₹{subTotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm text-slate-600">
                <span>GST Amount (18%)</span>
                <span className="font-medium">₹{gstAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between items-center text-sm text-slate-600">
                <span>Discount</span>
                <div className="w-24">
                  <input 
                    type="number" min="0" 
                    value={discount} 
                    onChange={(e) => setDiscount(Number(e.target.value))}
                    className="w-full bg-white border border-slate-200 rounded-md px-2 py-1 text-slate-900 text-right focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500" 
                  />
                </div>
              </div>
              <div className="pt-3 border-t border-slate-200 flex justify-between items-center">
                <span className="text-lg font-bold text-slate-800">Grand Total</span>
                <span className="text-2xl font-bold text-blue-600">₹{grandTotal.toFixed(2)}</span>
              </div>
              <div className="pt-3 flex justify-between items-center">
                <span className="text-sm font-medium text-slate-600">Amount Paid</span>
                <div className="w-32 relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 font-medium">₹</span>
                  <input 
                    type="number" min="0" max={grandTotal}
                    value={amountPaid === '' ? grandTotal : amountPaid} 
                    onChange={(e) => setAmountPaid(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-lg pl-8 pr-3 py-2 text-slate-900 font-bold focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500" 
                  />
                </div>
              </div>
              {amountPaid !== '' && Number(amountPaid) < grandTotal && (
                <div className="pt-2 flex justify-between items-center text-sm">
                  <span className="text-orange-600 font-medium">Outstanding to add</span>
                  <span className="text-orange-600 font-bold">₹{(grandTotal - Number(amountPaid)).toFixed(2)}</span>
                </div>
              )}
            </div>

            <button 
              onClick={handleSaveSale}
              disabled={loading || saleItems.length === 0}
              className="w-full flex justify-center py-3 px-4 border border-transparent rounded-lg shadow-sm shadow-blue-200 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
            >
              {loading ? 'Processing...' : 'Save & Print Invoice'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
