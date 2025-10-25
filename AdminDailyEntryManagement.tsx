import { useState, useEffect } from 'react';
import { localDB as supabase } from '../../lib/localdb';
import {
  Search, Calendar, Filter, Edit2, Trash2, X, Eye,
  Download, TrendingUp, Package, Users, DollarSign, AlertCircle
} from 'lucide-react';

interface DailyEntry {
  id: string;
  entry_number: string;
  entry_date: string;
  supplier_id: string;
  supplier_name: string;
  counter_user_id: string;
  counter_user_name: string;
  item_description: string;
  quantity: number;
  unit: string;
  price_per_unit: number;
  base_amount: number;
  extra_amount: number;
  total_amount: number;
  payment_mode: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

const UNITS = ['Kg', 'Liter', 'Piece', 'Gram', 'ML', 'Box', 'Dozen', 'Bundle', 'Bag'];

export default function AdminDailyEntryManagement() {
  const [entries, setEntries] = useState<DailyEntry[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [counterUsers, setCounterUsers] = useState<any[]>([]);
  const [selectedEntry, setSelectedEntry] = useState<DailyEntry | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [loading, setLoading] = useState(false);

  // Filters
  const [filters, setFilters] = useState({
    date: new Date().toISOString().split('T')[0],
    startDate: '',
    endDate: '',
    supplierId: '',
    counterUserId: '',
    paymentMode: '',
    searchTerm: ''
  });

  const [editForm, setEditForm] = useState({
    item_description: '',
    quantity: 0,
    unit: '',
    price_per_unit: 0,
    extra_amount: 0,
    payment_mode: '',
    notes: ''
  });

  useEffect(() => {
    loadEntries();
    loadSuppliers();
    loadCounterUsers();
  }, [filters.date, filters.startDate, filters.endDate, filters.supplierId, filters.counterUserId, filters.paymentMode]);

  const loadEntries = async () => {
    setLoading(true);
    try {
      const filterParams: any = {};
      
      if (filters.startDate && filters.endDate) {
        filterParams.startDate = filters.startDate;
        filterParams.endDate = filters.endDate;
      } else if (filters.date) {
        filterParams.date = filters.date;
      }

      if (filters.supplierId) filterParams.supplierId = filters.supplierId;
      if (filters.counterUserId) filterParams.counterUserId = filters.counterUserId;
      if (filters.paymentMode) filterParams.paymentMode = filters.paymentMode;

      const result = await supabase.getAllDailyEntries(filterParams);
      if (result.success) {
        setEntries(result.entries || []);
      }
    } finally {
      setLoading(false);
    }
  };

  const loadSuppliers = async () => {
    const result = await supabase.getAllSuppliers();
    if (result.success && result.suppliers) {
      setSuppliers(result.suppliers);
    }
  };

  const loadCounterUsers = async () => {
    const result = await supabase.getCounterUsers();
    if (result.success && result.users) {
      setCounterUsers(result.users);
    }
  };

  const openEditModal = (entry: DailyEntry) => {
    setSelectedEntry(entry);
    setEditForm({
      item_description: entry.item_description,
      quantity: entry.quantity,
      unit: entry.unit,
      price_per_unit: entry.price_per_unit,
      extra_amount: entry.extra_amount,
      payment_mode: entry.payment_mode,
      notes: entry.notes || ''
    });
    setShowEditModal(true);
  };

  const handleUpdateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEntry) return;

    setLoading(true);
    try {
      const result = await supabase.updateDailyEntry(selectedEntry.id, editForm);
      if (result.success) {
        alert('✅ Entry updated successfully!');
        setShowEditModal(false);
        loadEntries();
      } else {
        alert('❌ Failed: ' + result.error);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteEntry = async (entryId: string, entryNumber: string) => {
    if (!confirm(`Are you sure you want to delete entry ${entryNumber}? This action cannot be undone.`)) {
      return;
    }

    setLoading(true);
    try {
      const result = await supabase.deleteDailyEntry(entryId);
      if (result.success) {
        alert('✅ Entry deleted successfully!');
        loadEntries();
      } else {
        alert('❌ Failed: ' + result.error);
      }
    } finally {
      setLoading(false);
    }
  };

  const calculateTotal = () => {
    const baseAmount = editForm.quantity * editForm.price_per_unit;
    return baseAmount + editForm.extra_amount;
  };

  const getStats = () => {
    const totalEntries = entries.length;
    const totalAmount = entries.reduce((sum, entry) => sum + entry.total_amount, 0);
    const uniqueSuppliers = new Set(entries.map(e => e.supplier_id)).size;
    const uniqueCounters = new Set(entries.map(e => e.counter_user_id)).size;
    return { totalEntries, totalAmount, uniqueSuppliers, uniqueCounters };
  };

  const exportToCSV = () => {
    const headers = [
      'Entry Number', 'Date', 'Supplier', 'Counter User', 'Item', 
      'Quantity', 'Unit', 'Price/Unit', 'Base Amount', 'Extra Amount', 
      'Total Amount', 'Payment Mode', 'Notes'
    ];

    const rows = entries.map(entry => [
      entry.entry_number,
      entry.entry_date,
      entry.supplier_name,
      entry.counter_user_name,
      entry.item_description,
      entry.quantity,
      entry.unit,
      entry.price_per_unit,
      entry.base_amount,
      entry.extra_amount,
      entry.total_amount,
      entry.payment_mode,
      entry.notes || ''
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `daily-entries-${filters.date || 'all'}.csv`;
    a.click();
  };

  const filteredEntries = entries.filter(entry => {
    if (!filters.searchTerm) return true;
    const searchLower = filters.searchTerm.toLowerCase();
    return (
      entry.entry_number.toLowerCase().includes(searchLower) ||
      entry.supplier_name.toLowerCase().includes(searchLower) ||
      entry.counter_user_name.toLowerCase().includes(searchLower) ||
      entry.item_description.toLowerCase().includes(searchLower)
    );
  });

  const stats = getStats();

  return (
    <div className="h-full flex flex-col bg-gray-50 overflow-hidden">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-4 flex-shrink-0">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-800">Daily Entry Management</h2>
            <p className="text-sm text-gray-600 mt-1">View, edit, and manage all daily entries</p>
          </div>
          <button
            onClick={exportToCSV}
            disabled={entries.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-4 gap-4 mb-4">
          <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-blue-700">Total Entries</p>
                <p className="text-2xl font-bold text-blue-600">{stats.totalEntries}</p>
              </div>
              <Package className="w-8 h-8 text-blue-600" />
            </div>
          </div>
          <div className="bg-green-50 rounded-lg p-3 border border-green-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-green-700">Total Amount</p>
                <p className="text-2xl font-bold text-green-600">₹{stats.totalAmount.toLocaleString('en-IN')}</p>
              </div>
              <DollarSign className="w-8 h-8 text-green-600" />
            </div>
          </div>
          <div className="bg-orange-50 rounded-lg p-3 border border-orange-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-orange-700">Suppliers</p>
                <p className="text-2xl font-bold text-orange-600">{stats.uniqueSuppliers}</p>
              </div>
              <TrendingUp className="w-8 h-8 text-orange-600" />
            </div>
          </div>
          <div className="bg-purple-50 rounded-lg p-3 border border-purple-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-purple-700">Counter Users</p>
                <p className="text-2xl font-bold text-purple-600">{stats.uniqueCounters}</p>
              </div>
              <Users className="w-8 h-8 text-purple-600" />
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-6 gap-3">
          <div className="col-span-2">
            <label className="block text-xs font-medium text-gray-700 mb-1">Search</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
              <input
                type="text"
                value={filters.searchTerm}
                onChange={(e) => setFilters({ ...filters, searchTerm: e.target.value })}
                placeholder="Search entries..."
                className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Date</label>
            <input
              type="date"
              value={filters.date}
              onChange={(e) => setFilters({ ...filters, date: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Supplier</label>
            <select
              value={filters.supplierId}
              onChange={(e) => setFilters({ ...filters, supplierId: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-500"
            >
              <option value="">All Suppliers</option>
              {suppliers.map(supplier => (
                <option key={supplier.id} value={supplier.id}>{supplier.supplier_name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Counter User</label>
            <select
              value={filters.counterUserId}
              onChange={(e) => setFilters({ ...filters, counterUserId: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-500"
            >
              <option value="">All Users</option>
              {counterUsers.map(user => (
                <option key={user.id} value={user.id}>{user.full_name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Payment</label>
            <select
              value={filters.paymentMode}
              onChange={(e) => setFilters({ ...filters, paymentMode: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-500"
            >
              <option value="">All Modes</option>
              <option value="cash">Cash</option>
              <option value="credit">Credit</option>
              <option value="upi">UPI</option>
              <option value="card">Card</option>
            </select>
          </div>
        </div>
      </div>

      {/* Entries Table */}
      <div className="flex-1 overflow-y-auto p-6">
        {loading && entries.length === 0 ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600 mx-auto mb-4"></div>
            <p className="text-gray-600">Loading entries...</p>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl">
            <Package className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">No entries found</p>
            <p className="text-sm text-gray-500 mt-2">Try adjusting your filters</p>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-700">Entry #</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-700">Date</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-700">Supplier</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-700">Counter User</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-700">Item</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-700">Quantity</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-700">Amount</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-700">Payment</th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-gray-700">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {filteredEntries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-sm font-medium text-gray-800">
                        {entry.entry_number}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {new Date(entry.entry_date).toLocaleDateString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-800">{entry.supplier_name}</td>
                      <td className="px-4 py-3 text-sm text-gray-600">{entry.counter_user_name}</td>
                      <td className="px-4 py-3 text-sm text-gray-800">{entry.item_description}</td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {entry.quantity} {entry.unit}
                      </td>
                      <td className="px-4 py-3 text-sm font-semibold text-orange-600">
                        ₹{entry.total_amount.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-block px-2 py-1 rounded-full text-xs font-medium ${
                          entry.payment_mode === 'cash'
                            ? 'bg-green-100 text-green-800'
                            : entry.payment_mode === 'credit'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}>
                          {entry.payment_mode.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => {
                              setSelectedEntry(entry);
                              setShowDetailsModal(true);
                            }}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded transition-colors"
                            title="View Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => openEditModal(entry)}
                            className="p-1.5 text-orange-600 hover:bg-orange-50 rounded transition-colors"
                            title="Edit"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteEntry(entry.id, entry.entry_number)}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Edit Modal */}
      {showEditModal && selectedEntry && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h3 className="text-2xl font-bold text-gray-800">Edit Entry</h3>
                  <p className="text-sm text-gray-600 mt-1">{selectedEntry.entry_number}</p>
                </div>
                <button
                  onClick={() => setShowEditModal(false)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <form onSubmit={handleUpdateEntry} className="space-y-4">
                <div className="bg-gray-50 rounded-lg p-4 mb-4">
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <span className="text-gray-600">Supplier:</span>
                      <span className="ml-2 font-semibold">{selectedEntry.supplier_name}</span>
                    </div>
                    <div>
                      <span className="text-gray-600">Counter User:</span>
                      <span className="ml-2 font-semibold">{selectedEntry.counter_user_name}</span>
                    </div>
                    <div>
                      <span className="text-gray-600">Date:</span>
                      <span className="ml-2 font-semibold">
                        {new Date(selectedEntry.entry_date).toLocaleDateString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Item Description *</label>
                  <input
                    type="text"
                    required
                    value={editForm.item_description}
                    onChange={(e) => setEditForm({ ...editForm, item_description: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Quantity *</label>
                    <input
                      type="number"
                      required
                      step="0.01"
                      min="0.01"
                      value={editForm.quantity || ''}
                      onChange={(e) => setEditForm({ ...editForm, quantity: parseFloat(e.target.value) || 0 })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Unit *</label>
                    <select
                      value={editForm.unit}
                      onChange={(e) => setEditForm({ ...editForm, unit: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                    >
                      {UNITS.map((unit) => (
                        <option key={unit} value={unit}>
                          {unit}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Price Per {editForm.unit} *</label>
                  <input
                    type="number"
                    required
                    step="0.01"
                    min="0.01"
                    value={editForm.price_per_unit || ''}
                    onChange={(e) => setEditForm({ ...editForm, price_per_unit: parseFloat(e.target.value) || 0 })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Extra Amount</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={editForm.extra_amount || ''}
                    onChange={(e) => setEditForm({ ...editForm, extra_amount: parseFloat(e.target.value) || 0 })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Payment Mode *</label>
                  <div className="grid grid-cols-4 gap-2">
                    {(['cash', 'credit', 'upi', 'card'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setEditForm({ ...editForm, payment_mode: mode })}
                        className={`py-2 px-4 rounded-lg font-medium transition-colors ${
                          editForm.payment_mode === mode
                            ? 'bg-orange-600 text-white'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                      >
                        {mode.charAt(0).toUpperCase() + mode.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Notes</label>
                  <textarea
                    value={editForm.notes}
                    onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                    rows={3}
                  />
                </div>

                <div className="bg-orange-50 rounded-lg p-4 border border-orange-200">
                  <div className="flex justify-between items-center">
                    <span className="font-medium text-gray-700">New Total Amount:</span>
                    <span className="text-2xl font-bold text-orange-600">
                      ₹{calculateTotal().toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="flex gap-3 pt-4">
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 bg-orange-600 text-white py-3 rounded-lg font-semibold hover:bg-orange-700 transition-colors disabled:opacity-50"
                  >
                    {loading ? 'Updating...' : 'Update Entry'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowEditModal(false)}
                    disabled={loading}
                    className="flex-1 bg-gray-200 text-gray-800 py-3 rounded-lg font-semibold hover:bg-gray-300 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Details Modal */}
      {showDetailsModal && selectedEntry && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-2xl font-bold text-gray-800">Entry Details</h3>
                <button
                  onClick={() => setShowDetailsModal(false)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-xs text-gray-600 mb-1">Entry Number</p>
                    <p className="font-bold text-gray-800">{selectedEntry.entry_number}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-xs text-gray-600 mb-1">Date</p>
                    <p className="font-bold text-gray-800">
                      {new Date(selectedEntry.entry_date).toLocaleDateString('en-IN')}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-xs text-gray-600 mb-1">Supplier</p>
                    <p className="font-semibold text-gray-800">{selectedEntry.supplier_name}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-xs text-gray-600 mb-1">Counter User</p>
                    <p className="font-semibold text-gray-800">{selectedEntry.counter_user_name}</p>
                  </div>
                </div>

                <div className="bg-orange-50 rounded-lg p-4 border border-orange-200">
                  <p className="text-lg font-bold text-gray-800 mb-3">{selectedEntry.item_description}</p>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-gray-600">Quantity</p>
                      <p className="font-semibold text-gray-800">
                        {selectedEntry.quantity} {selectedEntry.unit}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-600">Rate</p>
                      <p className="font-semibold text-gray-800">
                        ₹{selectedEntry.price_per_unit}/{selectedEntry.unit}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-600">Base Amount</p>
                      <p className="font-semibold text-gray-800">₹{selectedEntry.base_amount.toFixed(2)}</p>
                    </div>
                    {selectedEntry.extra_amount > 0 && (
                      <div>
                        <p className="text-xs text-gray-600">Extra Amount</p>
                        <p className="font-semibold text-gray-800">+₹{selectedEntry.extra_amount.toFixed(2)}</p>
                      </div>
                    )}
                  </div>
                  <div className="mt-4 pt-4 border-t border-orange-300 flex justify-between items-center">
                    <span className="font-semibold text-gray-700">Total Amount:</span>
                    <span className="text-3xl font-bold text-orange-600">
                      ₹{selectedEntry.total_amount.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-xs text-gray-600 mb-1">Payment Mode</p>
                  <span className={`inline-block px-3 py-1 rounded-full text-sm font-medium ${
                    selectedEntry.payment_mode === 'cash'
                      ? 'bg-green-100 text-green-800'
                      : selectedEntry.payment_mode === 'credit'
                      ? 'bg-red-100 text-red-800'
                      : 'bg-blue-100 text-blue-800'
                  }`}>
                    {selectedEntry.payment_mode.toUpperCase()}
                  </span>
                </div>

                {selectedEntry.notes && (
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-xs text-gray-600 mb-1">Notes</p>
                    <p className="text-sm text-gray-800">{selectedEntry.notes}</p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4 text-xs text-gray-500">
                  <div>
                    <p>Created: {new Date(selectedEntry.created_at).toLocaleString('en-IN')}</p>
                  </div>
                  <div>
                    <p>Updated: {new Date(selectedEntry.updated_at).toLocaleString('en-IN')}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}