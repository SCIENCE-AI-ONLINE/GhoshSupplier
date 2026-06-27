import { useState, useEffect } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { IndianRupee, Package, Users, FileText, TrendingUp, AlertTriangle } from 'lucide-react';
import { collection, query, getDocs, where, Timestamp, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { startOfDay, endOfDay, startOfMonth, endOfMonth, subDays, format } from 'date-fns';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

export function Dashboard() {
  const [stats, setStats] = useState({
    todaySales: 0,
    monthlySales: 0,
    totalProducts: 0,
    lowStock: 0,
    totalCustomers: 0,
    todayProfit: 0,
    totalBills: 0,
  });
  
  const [salesData, setSalesData] = useState<any[]>([]);
  const [categoryData, setCategoryData] = useState<any[]>([]);

  useEffect(() => {
    // Real-time listener for products
    const unsubscribeProducts = onSnapshot(collection(db, 'products'), (snapshot) => {
      let total = 0;
      let low = 0;
      const categories: Record<string, number> = {};

      snapshot.forEach((doc) => {
        const data = doc.data();
        total++;
        if (data.stock < 10) low++; // Assuming < 10 is low stock
        
        if (data.category) {
          categories[data.category] = (categories[data.category] || 0) + 1;
        }
      });

      setStats(prev => ({
        ...prev,
        totalProducts: total,
        lowStock: low,
      }));

      const catData = Object.entries(categories).map(([name, value]) => ({
        name,
        value
      }));
      setCategoryData(catData);
    });

    // Real-time listener for customers
    const unsubscribeCustomers = onSnapshot(collection(db, 'customers'), (snapshot) => {
      setStats(prev => ({
        ...prev,
        totalCustomers: snapshot.size
      }));
    });

    // Real-time listener for sales
    const unsubscribeSales = onSnapshot(collection(db, 'sales'), (snapshot) => {
      const now = new Date();
      const todayStart = startOfDay(now);
      const todayEnd = endOfDay(now);
      const monthStart = startOfMonth(now);
      const monthEnd = endOfMonth(now);

      let todaySalesTotal = 0;
      let monthlySalesTotal = 0;
      let todayBills = 0;

      // For 7 days chart
      const last7Days = Array.from({ length: 7 }, (_, i) => {
        const d = subDays(now, 6 - i);
        return {
          date: d,
          name: format(d, 'EEE'),
          sales: 0
        };
      });

      snapshot.forEach((doc) => {
        const data = doc.data();
        const saleDate = data.date?.toDate() || new Date();
        const total = data.total_amount || 0;

        if (saleDate >= todayStart && saleDate <= todayEnd) {
          todaySalesTotal += total;
          todayBills++;
        }

        if (saleDate >= monthStart && saleDate <= monthEnd) {
          monthlySalesTotal += total;
        }

        // Add to 7 days chart
        last7Days.forEach(day => {
          if (format(day.date, 'yyyy-MM-dd') === format(saleDate, 'yyyy-MM-dd')) {
            day.sales += total;
          }
        });
      });

      setStats(prev => ({
        ...prev,
        todaySales: todaySalesTotal,
        monthlySales: monthlySalesTotal,
        totalBills: todayBills
      }));

      setSalesData(last7Days);
    });

    return () => {
      unsubscribeProducts();
      unsubscribeCustomers();
      unsubscribeSales();
    };
  }, []);

  const statCards = [
    { title: "Today's Sales", value: `₹${stats.todaySales}`, icon: IndianRupee, color: 'text-blue-600' },
    { title: "Monthly Sales", value: `₹${stats.monthlySales}`, icon: TrendingUp, color: 'text-emerald-600' },
    { title: "Total Products", value: stats.totalProducts, icon: Package, color: 'text-purple-600' },
    { title: "Low Stock Items", value: stats.lowStock, icon: AlertTriangle, color: 'text-orange-600' },
    { title: "Total Customers", value: stats.totalCustomers, icon: Users, color: 'text-indigo-600' },
    { title: "Bills Created", value: stats.totalBills, icon: FileText, color: 'text-teal-600' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Dashboard</h2>
        <p className="text-slate-500">Overview of your shop's performance</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {statCards.map((stat, i) => (
          <div key={i} className="bg-white p-5 border border-slate-200 rounded-xl shadow-sm flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <p className="text-xs font-semibold text-slate-500 uppercase mb-1 tracking-wider">{stat.title}</p>
              <stat.icon className={`w-5 h-5 ${stat.color}`} />
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-2">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-5 border border-slate-200 rounded-xl shadow-sm">
          <h3 className="font-bold text-slate-800 mb-4">Sales Overview (7 Days)</h3>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={salesData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" stroke="#64748b" />
                <YAxis stroke="#64748b" />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a' }}
                  itemStyle={{ color: '#3b82f6' }}
                />
                <Bar dataKey="sales" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-5 border border-slate-200 rounded-xl shadow-sm">
          <h3 className="font-bold text-slate-800 mb-4">Category Distribution</h3>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  fill="#8884d8"
                  paddingAngle={5}
                  dataKey="value"
                  label={({name, percent}) => `${name} ${(percent * 100).toFixed(0)}%`}
                  labelLine={false}
                >
                  {categoryData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip 
                  contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
