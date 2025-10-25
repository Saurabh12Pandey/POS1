import { useState, useEffect } from 'react';
import { localDB as supabase } from '../../lib/localdb';
import { useAuth } from '../../contexts/AuthContext';
import {
  Plus, X, CheckCircle, AlertCircle, Calendar, Package,
  Truck, DollarSign, User, Eye, Clock
} from 'lucide-react';

interface Supplier {
  id: string;
  supplier_name: string;
  phone_number: string;
  address: string;
}

interface DailyEntry {
  id: string;
  entry_number: string;
  entry_date: string;
  supplier_name: string;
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
}

const UNITS = ['Kg', 'Liter', 'Piece', 'Gram', 'ML', 'Box', 'Dozen', 'Bundle', 'Bag'];

export default function CounterDailyEntry() {
  const { user } = useAuth();
  const [mySuppliers, setMySuppliers] = useState<any[]>([]);
  const [todayEntries, setTodayEntries] = useState<DailyEntry[]>([]);
  const [showAddEntryModal, setShowAddEntryModal] = useState(false);
  const [showEntryDetailsModal, setShowEntryDetailsModal] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<DailyEntry | null>(null);
  const [loading, setLoading] = useState(false);
  const [todayDate, setTodayDate] = useState('');

  const [entryForm, setEntryForm] = useState({
    supplier_id: '',
    supplier_name: '',
    item_description: '',
    quantity: 0,
    unit: 'Kg',
    price_per_unit: 0,
    extra_amount: 0,
    payment_mode: 'credit' as 'cash' | 'credit' | 'upi' | 'card',
    notes: ''
  });

  useEffect(() => {
    if (user) {
      // Set today's date
      const today = new Date().toISOString().split('T')[0];
      setTodayDate(today);
      
      loadMySuppliers();
      loadTodayEntries();
    }
  }, [user]);

  const loadMySuppliers = async () => {
    if (!user) return;
    const result = await supabase.getCounterAssignments(user.id);
    if (result.success && result.assignments) {
      setMySuppliers(result.assignments);
    }
  };

  const loadTodayEntries = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const result = await supabase.getCounterTodayEntries(user.id);
      if (result.success) {
        setTodayEntries(result.entries || []);
      }
    } finally {
      setLoading(false);
    }
  };

  const openAddEntryModal = (supplier: any) => {
    setEntryForm({
      supplier_id: supplier.supplier_id,
      supplier_name: supplier.supplier_name,
      item_description: '',
      quantity: 0,
      unit: 'Kg',
      price_per_unit: 0,
      extra_amount: 0,
      payment_mode: 'credit',
      notes: ''
    });
    setShowAddEntryModal(true);
  };

  const calculateTotal = () => {
    const baseAmount = entryForm.quantity * entryForm.price_per_unit;
    return baseAmount + entryForm.extra_amount;
  };

  const handleSubmitEntry = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user) {
      alert('User not found');
      return;
    }

    if (entryForm.quantity <= 0 || entryForm.price_per_unit <= 0) {
      alert('Quantity and price must be positive values');
      return;
    }

    if (!entryForm.item_description.trim()) {
      alert('Please enter item description');
      return;
    }

    setLoading(true);
    try {
      const result = await supabase.createDailyEntry({
        ...entryForm,
        counter_user_id: user.id,
        counter_user_name: user.full_name
      });

      if (result.success) {
        alert('✅ ' + result.message);
        setShowAddEntryModal(false);
        setEntryForm({
          supplier_id: '',
          supplier_name: '',
          item_description: '',
          quantity: 0,
          unit: 'Kg',
          price_per_unit: 0,
          extra_amount: 0,
          payment_mode: 'credit',
          notes: ''
        });
        loadTodayEntries();
      } else {
        alert('❌ Failed: ' + result.error);
      }
    } catch (error: any) {
      alert('❌ Error: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const getTodayStats = () => {
    const totalEntries = todayEntries.length;
    const totalAmount = todayEntries.reduce((sum, entry) => sum + entry.total_amount, 0);
    return { totalEntries, totalAmount };
  };

  const stats = getTodayStats();

  return (
    <div className="h-full flex flex-col bg-gray-50 overflow-hidden">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-4 flex-shrink-0">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-800">Daily Entry</h2>
            <p className="text-sm text-gray-600 mt-1 flex items-center gap-2">
              <Calendar className="w-4 h-4" />
              Today: {new Date().toLocaleDateString('en-IN', { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              })}
            </p>
          </div>
          <div className="flex gap-3">
            <div className="bg-orange-50 rounded-lg px-4 py-2 border border-orange-200">
              <p className="text-xs text-orange-700">Today's Entries</p>
              <p className="text-2xl font-bold text-orange-600">{stats.totalEntries}</p>
            </div>
            <div className="bg-green-50 rounded-lg px-4 py-2 border border-green-200">
              <p className="text-xs text-green-700">Total Amount</p>
              <p className="text-2xl font-bold text-green-600">₹{stats.totalAmount.toLocaleString('en-IN')}</p>
            </div>
          </div>
        </div>

        <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
          <p className="text-sm text-blue-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            <strong>Note:</strong> You can only add entries for TODAY. All entries are immediately sent to admin.
          </p>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {/* My Suppliers */}
        <div className="mb-6">
          <h3 className="text-lg font-semibold text-gray-800 mb-4">My Assigned Suppliers</h3>
          {mySuppliers.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-xl">
              <Truck className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-600">No suppliers assigned yet</p>
              <p className="text-sm text-gray-500 mt-2">Contact admin to assign suppliers</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {mySuppliers.map((supplier) => (
                <div
                  key={supplier.id}
                  className="bg-white rounded-xl p-5 border border-gray-200 hover:shadow-lg transition-shadow"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1">
                      <h4 className="font-semibold text-gray-800 text-lg">
                        {supplier.supplier_name}
                      </h4>
                      {supplier.supplier_phone && (
                        <p className="text-sm text-gray-600 mt-1">{supplier.supplier_phone}</p>
                      )}
                    </div>
                    <div className="p-2 bg-orange-100 rounded-lg">
                      <Truck className="w-5 h-5 text-orange-600" />
                    </div>
                  </div>
                  <button
                    onClick={() => openAddEntryModal(supplier)}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Add Entry
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Today's Entries */}
        <div>
          <h3 className="text-lg font-semibold text-gray-800 mb-4">Today's Entries</h3>
          {todayEntries.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-xl">
              <Package className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-600">No entries yet for today</p>
              <p className="text-sm text-gray-500 mt-2">Start adding entries from your assigned suppliers</p>
            </div>
          ) : (
            <div className="space-y-4">
              {todayEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="bg-white rounded-xl p-5 border border-gray-200 hover:shadow-md transition-shadow"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h4 className="font-semibold text-gray-800">{entry.item_description}</h4>
                        <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                          entry.payment_mode === 'cash'
                            ? 'bg-green-100 text-green-800'
                            : entry.payment_mode === 'credit'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}>
                          {entry.payment_mode.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-sm text-gray-600 mb-2">
                        Supplier: <strong>{entry.supplier_name}</strong>
                      </p>
                      <div className="grid grid-cols-2 gap-3 mt-3">
                        <div className="bg-gray-50 rounded-lg p-2">
                          <p className="text-xs text-gray-600">Quantity</p>
                          <p className="font-semibold text-gray-800">
                            {entry.quantity} {entry.unit}
                          </p>
                        </div>
                        <div className="bg-gray-50 rounded-lg p-2">
                          <p className="text-xs text-gray-600">Rate</p>
                          <p className="font-semibold text-gray-800">
                            ₹{entry.price_per_unit}/{entry.unit}
                          </p>
                        </div>
                        {entry.extra_amount > 0 && (
                          <div className="bg-yellow-50 rounded-lg p-2">
                            <p className="text-xs text-yellow-700">Extra Amount</p>
                            <p className="font-semibold text-yellow-800">
                              +₹{entry.extra_amount.toLocaleString('en-IN')}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="text-right ml-4">
                      <p className="text-2xl font-bold text-orange-600 mb-2">
                        ₹{entry.total_amount.toLocaleString('en-IN')}
                      </p>
                      <p className="text-xs text-gray-500 mb-3">
                        #{entry.entry_number}
                      </p>
                      <button
                        onClick={() => {
                          setSelectedEntry(entry);
                          setShowEntryDetailsModal(true);
                        }}
                        className="flex items-center gap-2 px-3 py-1.5 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors text-sm"
                      >
                        <Eye className="w-4 h-4" />
                        View
                      </button>
                    </div>
                  </div>

                  {entry.notes && (
                    <div className="mt-3 pt-3 border-t border-gray-200">
                      <p className="text-xs text-gray-600">Notes:</p>
                      <p className="text-sm text-gray-800">{entry.notes}</p>
                    </div>
                  )}

                  <div className="mt-3 flex items-center justify-between text-xs text-gray-500">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(entry.created_at).toLocaleTimeString('en-IN')}
                    </span>
                    <span className="flex items-center gap-1 text-green-600">
                      <CheckCircle className="w-3 h-3" />
                      Sent to Admin
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add Entry Modal */}
      {showAddEntryModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h3 className="text-2xl font-bold text-gray-800">Add Daily Entry</h3>
                  <p className="text-sm text-gray-600 mt-1">
                    Supplier: <strong>{entryForm.supplier_name}</strong>
                  </p>
                </div>
                <button
                  onClick={() => setShowAddEntryModal(false)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <form onSubmit={handleSubmitEntry} className="space-y-4">
                {/* Item Description */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Item Description *
                  </label>
                  <input
                    type="text"
                    required
                    value={entryForm.item_description}
                    onChange={(e) => setEntryForm({ ...entryForm, item_description: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                    placeholder="e.g., Buffalo Milk, Fresh Vegetables, etc."
                  />
                </div>

                {/* Quantity and Unit */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Quantity *
                    </label>
                    <input
                      type="number"
                      required
                      step="0.01"
                      min="0.01"
                      value={entryForm.quantity || ''}
                      onChange={(e) => setEntryForm({ ...entryForm, quantity: parseFloat(e.target.value) || 0 })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                      placeholder="0.00"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Unit *
                    </label>
                    <select
                      value={entryForm.unit}
                      onChange={(e) => setEntryForm({ ...entryForm, unit: e.target.value })}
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

                {/* Price Per Unit */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Price Per {entryForm.unit} *
                  </label>
                  <div className="relative">
                    <DollarSign className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                    <input
                      type="number"
                      required
                      step="0.01"
                      min="0.01"
                      value={entryForm.price_per_unit || ''}
                      onChange={(e) => setEntryForm({ ...entryForm, price_per_unit: parseFloat(e.target.value) || 0 })}
                      className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                      placeholder="0.00"
                    />
                  </div>
                </div>

                {/* Extra Amount */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Extra Amount (Optional)
                  </label>
                  <div className="relative">
                    <DollarSign className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={entryForm.extra_amount || ''}
                      onChange={(e) => setEntryForm({ ...entryForm, extra_amount: parseFloat(e.target.value) || 0 })}
                      className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                      placeholder="0.00"
                    />
                  </div>
                  <p className="text-xs text-gray-500 mt-1">Any additional charges</p>
                </div>

                {/* Payment Mode */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Payment Mode *
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {(['cash', 'credit', 'upi', 'card'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setEntryForm({ ...entryForm, payment_mode: mode })}
                        className={`py-2 px-4 rounded-lg font-medium transition-colors ${
                          entryForm.payment_mode === mode
                            ? 'bg-orange-600 text-white'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                      >
                        {mode.charAt(0).toUpperCase() + mode.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Notes (Optional)
                  </label>
                  <textarea
                    value={entryForm.notes}
                    onChange={(e) => setEntryForm({ ...entryForm, notes: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                    placeholder="Add any additional notes..."
                    rows={3}
                  />
                </div>

                {/* Total Calculation */}
                <div className="bg-orange-50 rounded-lg p-4 border border-orange-200">
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-700">Base Amount:</span>
                      <span className="font-medium">
                        ₹{(entryForm.quantity * entryForm.price_per_unit).toFixed(2)}
                      </span>
                    </div>
                    {entryForm.extra_amount > 0 && (
                      <div className="flex justify-between">
                        <span className="text-gray-700">Extra Amount:</span>
                        <span className="font-medium">+₹{entryForm.extra_amount.toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t border-orange-300">
                      <span className="font-semibold text-gray-800">Total Amount:</span>
                      <span className="text-2xl font-bold text-orange-600">
                        ₹{calculateTotal().toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Warning */}
                <div className="bg-yellow-50 rounded-lg p-4 border border-yellow-200">
                  <p className="text-sm text-yellow-800 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4" />
                    <strong>Important:</strong> This entry will be immediately sent to admin and cannot be edited by you.
                  </p>
                </div>

                {/* Buttons */}
                <div className="flex gap-3 pt-4">
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 bg-orange-600 text-white py-3 rounded-lg font-semibold hover:bg-orange-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loading ? 'Submitting...' : 'Submit Entry'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddEntryModal(false)}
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

      {/* Entry Details Modal */}
      {showEntryDetailsModal && selectedEntry && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-2xl font-bold text-gray-800">Entry Details</h3>
                <button
                  onClick={() => setShowEntryDetailsModal(false)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="space-y-4">
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-xs text-gray-600 mb-1">Entry Number</p>
                  <p className="font-bold text-gray-800">{selectedEntry.entry_number}</p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-xs text-gray-600 mb-1">Supplier</p>
                    <p className="font-semibold text-gray-800">{selectedEntry.supplier_name}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-xs text-gray-600 mb-1">Date</p>
                    <p className="font-semibold text-gray-800">
                      {new Date(selectedEntry.entry_date).toLocaleDateString('en-IN')}
                    </p>
                  </div>
                </div>

                <div className="bg-orange-50 rounded-lg p-4 border border-orange-200">
                  <p className="text-sm font-semibold text-gray-800 mb-3">{selectedEntry.item_description}</p>
                  <div className="grid grid-cols-2 gap-3">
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
                  <div className="mt-3 pt-3 border-t border-orange-300 flex justify-between items-center">
                    <span className="text-sm font-medium text-gray-700">Total Amount:</span>
                    <span className="text-2xl font-bold text-orange-600">
                      ₹{selectedEntry.total_amount.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-xs text-gray-600 mb-1">Payment Mode</p>
                  <span className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${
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

                <div className="bg-green-50 rounded-lg p-4 border border-green-200">
                  <p className="text-sm text-green-800 flex items-center gap-2">
                    <CheckCircle className="w-4 h-4" />
                    Entry submitted successfully and sent to admin
                  </p>
                  <p className="text-xs text-gray-600 mt-2">
                    Submitted at: {new Date(selectedEntry.created_at).toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}