import { useState, useEffect, FormEvent } from 'react';
import { collection, getDocs, addDoc, updateDoc, deleteDoc, doc, query, orderBy } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Customer } from '../types';
import { Plus, Search, Edit2, Trash2, X, Phone, MapPin, IndianRupee } from 'lucide-react';

export function Customers() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState<number | ''>('');
  
  const initialFormState = {
    name: '', phone: '', address: '', gst_number: '', outstanding_amount: 0
  };
  const [formData, setFormData] = useState<Customer>(initialFormState);

  const fetchCustomers = async () => {
    setLoading(true);
    try {
      const q = query(collection(db, 'customers'), orderBy('created_at', 'desc'));
      const snapshot = await getDocs(q);
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer));
      setCustomers(data);
    } catch (error) {
      console.error("Error fetching customers:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCustomers();
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const dataToSave: any = {
        ...formData,
        outstanding_amount: Number(formData.outstanding_amount),
      };

      delete dataToSave.id;
      if (!editingId) {
        dataToSave.created_at = new Date();
      } else {
        delete dataToSave.created_at;
      }

      if (editingId) {
        await updateDoc(doc(db, 'customers', editingId), dataToSave);
      } else {
        await addDoc(collection(db, 'customers'), dataToSave);
      }
      setIsModalOpen(false);
      fetchCustomers();
    } catch (error) {
      console.error("Error saving customer:", error);
    }
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this customer?')) {
      await deleteDoc(doc(db, 'customers', id));
      fetchCustomers();
    }
  };

  const openEditModal = (customer: Customer) => {
    setFormData(customer);
    setEditingId(customer.id!);
    setIsModalOpen(true);
  };

  const openAddModal = () => {
    setFormData(initialFormState);
    setEditingId(null);
    setIsModalOpen(true);
  };

  const openPaymentModal = (customer: Customer) => {
    setFormData(customer);
    setEditingId(customer.id!);
    setPaymentAmount('');
    setPaymentModalOpen(true);
  };

  const handlePaymentSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingId || !paymentAmount || Number(paymentAmount) <= 0) return;
    
    try {
      const currentOutstanding = formData.outstanding_amount || 0;
      const newOutstanding = Math.max(0, currentOutstanding - Number(paymentAmount));
      
      await updateDoc(doc(db, 'customers', editingId), {
        outstanding_amount: newOutstanding
      });
      
      // Optionally, we could record this payment in a 'payments' collection
      await addDoc(collection(db, 'payments'), {
        customer_id: editingId,
        customer_name: formData.name,
        amount: Number(paymentAmount),
        date: new Date(),
        type: 'received'
      });
      
      setPaymentModalOpen(false);
      fetchCustomers();
    } catch (error) {
      console.error("Error saving payment:", error);
    }
  };

  const filteredCustomers = customers.filter(c => 
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.phone.includes(searchTerm)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Customers</h2>
          <p className="text-slate-500">Manage customer directory and dues</p>
        </div>
        <button
          onClick={openAddModal}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg font-medium transition-colors shadow-sm shadow-blue-200"
        >
          <Plus className="w-4 h-4" />
          Add Customer
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="Search by name or phone..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-white border border-slate-200 text-slate-900 rounded-lg pl-10 pr-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm"
            />
          </div>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-100/50">
              <tr className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                <th className="px-4 py-3">Customer Name</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">GST Number</th>
                <th className="px-4 py-3">Outstanding (₹)</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="text-sm text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">Loading customers...</td>
                </tr>
              ) : filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">No customers found.</td>
                </tr>
              ) : (
                filteredCustomers.map((customer) => (
                  <tr key={customer.id} className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors">
                    <td className="px-4 py-2 font-medium text-slate-900">{customer.name}</td>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-1"><Phone className="w-3 h-3 text-slate-400"/> {customer.phone}</div>
                      <div className="flex items-center gap-1 text-xs mt-1 text-slate-500"><MapPin className="w-3 h-3 text-slate-400"/> {customer.address}</div>
                    </td>
                    <td className="px-4 py-2">{customer.gst_number || '-'}</td>
                    <td className="px-4 py-2">
                      <span className={customer.outstanding_amount > 0 ? 'text-orange-600 font-bold' : 'text-slate-500'}>
                        {customer.outstanding_amount > 0 ? `₹${customer.outstanding_amount.toFixed(2)}` : '₹0.00'}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-right space-x-2">
                      {customer.outstanding_amount > 0 && (
                        <button onClick={() => openPaymentModal(customer)} title="Receive Payment" className="text-slate-400 hover:text-emerald-600 transition-colors">
                          <IndianRupee className="w-4 h-4 inline" />
                        </button>
                      )}
                      <button onClick={() => openEditModal(customer)} title="Edit Customer" className="text-slate-400 hover:text-blue-600 transition-colors">
                        <Edit2 className="w-4 h-4 inline" />
                      </button>
                      <button onClick={() => handleDelete(customer.id!)} title="Delete Customer" className="text-slate-400 hover:text-red-600 transition-colors">
                        <Trash2 className="w-4 h-4 inline" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {paymentModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-sm">
            <div className="flex justify-between items-center p-6 border-b border-slate-100">
              <h3 className="font-bold text-slate-800">Receive Payment</h3>
              <button onClick={() => setPaymentModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handlePaymentSubmit} className="p-6 space-y-4">
              <div>
                <p className="text-sm text-slate-500 mb-1">Customer</p>
                <p className="font-medium text-slate-900">{formData.name}</p>
              </div>
              <div>
                <p className="text-sm text-slate-500 mb-1">Total Outstanding</p>
                <p className="text-xl font-bold text-orange-600">₹{(formData.outstanding_amount || 0).toFixed(2)}</p>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Payment Amount (₹) *</label>
                <input 
                  type="number" 
                  step="0.01" 
                  min="0"
                  max={formData.outstanding_amount}
                  required 
                  value={paymentAmount} 
                  onChange={e => setPaymentAmount(e.target.value === '' ? '' : Number(e.target.value))} 
                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500" 
                />
              </div>
              <div className="flex justify-end gap-3 pt-4 mt-6 border-t border-slate-100">
                <button type="button" onClick={() => setPaymentModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-500 hover:text-slate-700 transition-colors">Cancel</button>
                <button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm shadow-emerald-200">Save Payment</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-md">
            <div className="flex justify-between items-center p-6 border-b border-slate-100">
              <h3 className="font-bold text-slate-800">{editingId ? 'Edit Customer' : 'Add New Customer'}</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Name *</label>
                <input type="text" required value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Phone</label>
                <input type="text" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Address</label>
                <textarea value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500" rows={2} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">GST Number</label>
                <input type="text" value={formData.gst_number} onChange={e => setFormData({...formData, gst_number: e.target.value})} className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Outstanding Balance (₹)</label>
                <input type="number" step="0.01" value={formData.outstanding_amount} onChange={e => setFormData({...formData, outstanding_amount: Number(e.target.value)})} className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500" />
              </div>
              
              <div className="flex justify-end gap-3 pt-4 mt-6 border-t border-slate-100">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-500 hover:text-slate-700 transition-colors">Cancel</button>
                <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm shadow-blue-200">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
