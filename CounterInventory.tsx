import { useState, useEffect } from 'react';
import { localDB as supabase } from '../../lib/localdb';
import { useAuth } from '../../contexts/AuthContext';
import {
  Package, Search, Plus, X, Truck, DollarSign, Calendar,
  AlertCircle, CheckCircle, Phone, MapPin, Trash2, Eye, FileText
} from 'lucide-react';

interface Supplier {
  id: string;
  supplier_name: string;
  phone_number: string;
  address: string;
  total_supplied_value: number;
  total_paid: number;
  balance: number;
}

interface CounterAssignment {
  id: string;
  counter_user_id: string;
  supplier_id: string;
  supplier_name: string;
  supplier_phone: string;
  assigned_at: string;
}

interface SupplierTransaction {
  id: string;
  receipt_number: string;
  receipt_date: string;
  total_amount: number;
  payment_mode: string;
  notes?: string;
  items: Array<{
    id: string;
    item_name: string;
    quantity: number;
    unit: string;
    price_per_unit: number;
    total_price: number;
  }>;
  created_at: string;
}

const UNITS = ['Kg', 'Liter', 'Piece', 'Box', 'Carton', 'Dozen', 'Gram', 'ML', 'Packet', 'Bundle'];

export default function CounterInventory() {
  const { user } = useAuth();
  const [mySuppliers, setMySuppliers] = useState<CounterAssignment[]>([]);
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [supplierSummary, setSupplierSummary] = useState<any>(null);
  const [transactions, setTransactions] = useState<SupplierTransaction[]>([]);
  const [showAddReceiptModal, setShowAddReceiptModal] = useState(false);
  const [showTransactionDetailsModal, setShowTransactionDetailsModal] = useState(false);
  const [selectedTransaction, setSelectedTransaction] = useState<SupplierTransaction | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);

  const [receiptForm, setReceiptForm] = useState({
    supplier_id: '',
    supplier_name: '',
    payment_mode: 'cash' as 'cash' | 'credit' | 'upi',
    notes: '',
    items: [] as Array<{
      item_name: string;
      quantity: number;
      unit: string;
      price_per_unit: number;
    }>
  });

  useEffect(() => {
    if (user) {
      loadMySuppliers();
    }
  }, [user]);

  const loadMySuppliers = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const result = await supabase.getCounterAssignments(user.id);
      console.log('Counter assignments result:', result);
      
      if (result.success && result.assignments) {
        setMySuppliers(result.assignments);
      } else {
        console.error('Failed to load suppliers:', result.error);
      }
    } catch (error) {
      console.error('Error loading suppliers:', error);
    } finally {
      setLoading(false);
    }
  };

  const viewSupplierDetails = async (assignment: CounterAssignment) => {
    setLoading(true);
    try {
      // Get supplier details
      const supplierResult = await supabase.getSupplierById(assignment.supplier_id);
      if (supplierResult.success && supplierResult.supplier) {
        setSelectedSupplier(supplierResult.supplier);
      }

      // Get supplier summary
      const summaryResult = await supabase.getSupplierSummary(assignment.supplier_id);
      if (summaryResult.success) {
        setSupplierSummary({
          total_debit: summaryResult.total_debit || 0,
          total_credit: summaryResult.total_credit || 0,
          balance: summaryResult.balance || 0
        });
      }

      // Get supplier transactions
      const transactionsResult = await supabase.getSupplierTransactions(assignment.supplier_id);
      console.log('Transactions result:', transactionsResult);
      if (transactionsResult.success && transactionsResult.transactions) {
        setTransactions(transactionsResult.transactions);
      } else {
        setTransactions([]);
      }
    } catch (error) {
      console.error('Error loading supplier details:', error);
    } finally {
      setLoading(false);
    }
  };

  const openAddReceiptModal = (supplier: Supplier) => {
    setReceiptForm({
      supplier_id: supplier.id,
      supplier_name: supplier.supplier_name,
      payment_mode: 'cash',
      notes: '',
      items: [{ item_name: '', quantity: 0, unit: 'Kg', price_per_unit: 0 }]
    });
    setShowAddReceiptModal(true);
  };

  const addItemToReceipt = () => {
    setReceiptForm({
      ...receiptForm,
      items: [...receiptForm.items, { item_name: '', quantity: 0, unit: 'Kg', price_per_unit: 0 }]
    });
  };

  const updateReceiptItem = (index: number, field: string, value: any) => {
    const newItems = [...receiptForm.items];
    newItems[index] = { ...newItems[index], [field]: value };
    setReceiptForm({ ...receiptForm, items: newItems });
  };

  const removeReceiptItem = (index: number) => {
    const newItems = receiptForm.items.filter((_, i) => i !== index);
    setReceiptForm({ ...receiptForm, items: newItems });
  };

  const handleSubmitReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (receiptForm.items.length === 0) {
      alert('Please add at least one item');
      return;
    }

    const hasEmptyItems = receiptForm.items.some(
      item => !item.item_name.trim() || item.quantity <= 0 || item.price_per_unit <= 0
    );

    if (hasEmptyItems) {
      alert('Please fill in all item details properly');
      return;
    }

    setLoading(true);
    try {
      const totalAmount = receiptForm.items.reduce(
        (sum, item) => sum + (item.quantity * item.price_per_unit),
        0
      );

      const receiptData = {
        supplier_id: receiptForm.supplier_id,
        receipt_date: new Date().toISOString().split('T')[0],
        total_amount: totalAmount,
        payment_mode: receiptForm.payment_mode,
        notes: receiptForm.notes,
        items: receiptForm.items.map(item => ({
          item_name: item.item_name,
          quantity: item.quantity,
          unit: item.unit,
          price_per_unit: item.price_per_unit,
          total_price: item.quantity * item.price_per_unit
        }))
      };

      const result = await supabase.createInventoryReceipt(receiptData);

      if (result.success) {
        alert('✅ Receipt submitted successfully! Entry added to supplier ledger.');
        setShowAddReceiptModal(false);
        setReceiptForm({
          supplier_id: '',
          supplier_name: '',
          payment_mode: 'cash',
          notes: '',
          items: []
        });

        // Reload supplier details if viewing
        if (selectedSupplier) {
          const assignment = mySuppliers.find(a => a.supplier_id === selectedSupplier.id);
          if (assignment) {
            await viewSupplierDetails(assignment);
          }
        }
      } else {
        alert('Failed to submit receipt: ' + result.error);
      }
    } catch (error) {
      console.error('Error submitting receipt:', error);
      alert('An error occurred while submitting the receipt');
    } finally {
      setLoading(false);
    }
  };

  const goBackToList = () => {
    setSelectedSupplier(null);
    setSupplierSummary(null);
    setTransactions([]);
  };

  const filteredSuppliers = mySuppliers.filter(supplier =>
    supplier.supplier_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    supplier.supplier_phone?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Loading state
  if (loading && mySuppliers.length === 0) {
    return (
      <div className="h-full flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading suppliers...</p>
        </div>
      </div>
    );
  }

  // Supplier Detail View
  if (selectedSupplier) {
    return (
      <div className="h-full flex flex-col bg-gray-50 overflow-hidden">
        {/* Header */}
        <div className="bg-white border-b border-gray-200 px-6 py-4 flex-shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={goBackToList}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
              <div>
                <h2 className="text-2xl font-bold text-gray-800">{selectedSupplier.supplier_name}</h2>
                <div className="flex items-center gap-4 mt-1 text-sm text-gray-600">
                  {selectedSupplier.phone_number && (
                    <span className="flex items-center gap-1">
                      <Phone className="w-4 h-4" />
                      {selectedSupplier.phone_number}
                    </span>
                  )}
                  {selectedSupplier.address && (
                    <span className="flex items-center gap-1">
                      <MapPin className="w-4 h-4" />
                      {selectedSupplier.address}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <button
              onClick={() => openAddReceiptModal(selectedSupplier)}
              className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
            >
              <Plus className="w-5 h-5" />
              Add Entry
            </button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="p-6 bg-white border-b border-gray-200 flex-shrink-0">
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-orange-50 rounded-xl p-4 border border-orange-200">
              <p className="text-sm text-orange-700 mb-1">Total Supplied</p>
              <p className="text-2xl font-bold text-orange-600">
                ₹{(supplierSummary?.total_debit || 0).toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-green-50 rounded-xl p-4 border border-green-200">
              <p className="text-sm text-green-700 mb-1">Total Paid</p>
              <p className="text-2xl font-bold text-green-600">
                ₹{(supplierSummary?.total_credit || 0).toLocaleString('en-IN')}
              </p>
            </div>
            <div className={`rounded-xl p-4 border ${
              (supplierSummary?.balance || 0) > 0
                ? 'bg-red-50 border-red-200'
                : (supplierSummary?.balance || 0) < 0
                ? 'bg-blue-50 border-blue-200'
                : 'bg-green-50 border-green-200'
            }`}>
              <p className="text-sm text-gray-700 mb-1">
                {(supplierSummary?.balance || 0) > 0
                  ? 'Balance (We Owe)'
                  : (supplierSummary?.balance || 0) < 0
                  ? 'Advance Given'
                  : 'Balance'}
              </p>
              <p className={`text-2xl font-bold ${
                (supplierSummary?.balance || 0) > 0
                  ? 'text-red-600'
                  : (supplierSummary?.balance || 0) < 0
                  ? 'text-blue-600'
                  : 'text-green-600'
              }`}>
                ₹{Math.abs(supplierSummary?.balance || 0).toLocaleString('en-IN')}
              </p>
            </div>
          </div>
        </div>

        {/* Transactions List */}
        <div className="flex-1 overflow-y-auto p-6">
          <h3 className="text-lg font-semibold text-gray-800 mb-4">Transaction History</h3>
          
          {transactions.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-xl">
              <FileText className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-600 mb-2">No transactions yet</p>
              <p className="text-sm text-gray-500">Click "Add Entry" to record your first transaction</p>
            </div>
          ) : (
            <div className="space-y-4">
              {transactions.map((transaction) => (
                <div
                  key={transaction.id}
                  className="bg-white rounded-xl p-5 border border-gray-200 hover:shadow-md transition-shadow"
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-orange-100 rounded-lg">
                        <Package className="w-5 h-5 text-orange-600" />
                      </div>
                      <div>
                        <h4 className="font-semibold text-gray-800">Receipt #{transaction.receipt_number}</h4>
                        <p className="text-sm text-gray-600 flex items-center gap-2 mt-1">
                          <Calendar className="w-4 h-4" />
                          {new Date(transaction.receipt_date).toLocaleDateString('en-IN')}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold text-orange-600">
                        ₹{transaction.total_amount.toLocaleString('en-IN')}
                      </p>
                      <span className={`inline-block px-3 py-1 rounded-full text-xs font-medium mt-1 ${
                        transaction.payment_mode === 'cash'
                          ? 'bg-green-100 text-green-800'
                          : transaction.payment_mode === 'credit'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-blue-100 text-blue-800'
                      }`}>
                        {transaction.payment_mode.toUpperCase()}
                      </span>
                    </div>
                  </div>

                  {transaction.items && transaction.items.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-gray-200">
                      <p className="text-xs text-gray-500 mb-2">Items:</p>
                      <div className="space-y-1">
                        {transaction.items.slice(0, 3).map((item, idx) => (
                          <p key={idx} className="text-sm text-gray-700">
                            • {item.item_name} - {item.quantity} {item.unit} × ₹{item.price_per_unit}
                          </p>
                        ))}
                        {transaction.items.length > 3 && (
                          <p className="text-xs text-gray-500">+{transaction.items.length - 3} more items</p>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="mt-3 flex items-center justify-between">
                    <p className="text-xs text-gray-500">
                      Added on {new Date(transaction.created_at).toLocaleString('en-IN')}
                    </p>
                    <button
                      onClick={() => {
                        setSelectedTransaction(transaction);
                        setShowTransactionDetailsModal(true);
                      }}
                      className="flex items-center gap-2 px-3 py-1 text-sm text-orange-600 hover:bg-orange-50 rounded-lg transition-colors"
                    >
                      <Eye className="w-4 h-4" />
                      View Details
                    </button>
                  </div>

                  <div className="mt-3 bg-blue-50 rounded-lg p-3 border border-blue-200">
                    <p className="text-xs text-blue-800">
                      <AlertCircle className="w-4 h-4 inline mr-1" />
                      <strong>Note:</strong> Entries cannot be edited or deleted after submission. Admin can view all entries in the Ledger system.
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Suppliers List View
  return (
    <div className="h-full flex flex-col bg-gray-50 overflow-hidden">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-4 flex-shrink-0">
        <h2 className="text-2xl font-bold text-gray-800 mb-4">My Assigned Suppliers</h2>
        
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
          <input
            type="text"
            placeholder="Search suppliers..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
          />
        </div>
      </div>

      {/* Suppliers Grid */}
      <div className="flex-1 overflow-y-auto p-6">
        {filteredSuppliers.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl">
            <Truck className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600 mb-2">
              {mySuppliers.length === 0
                ? 'No suppliers assigned yet'
                : 'No suppliers match your search'}
            </p>
            <p className="text-sm text-gray-500">
              {mySuppliers.length === 0
                ? 'Please contact admin to assign suppliers to you'
                : 'Try a different search term'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredSuppliers.map((assignment) => (
              <div
                key={assignment.id}
                className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 hover:shadow-lg transition-all cursor-pointer"
                onClick={() => viewSupplierDetails(assignment)}
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <h3 className="font-semibold text-gray-800 text-lg mb-2">
                      {assignment.supplier_name}
                    </h3>
                    {assignment.supplier_phone && (
                      <p className="text-sm text-gray-600 flex items-center gap-1">
                        <Phone className="w-4 h-4" />
                        {assignment.supplier_phone}
                      </p>
                    )}
                  </div>
                  <div className="p-2 bg-orange-100 rounded-lg">
                    <Truck className="w-6 h-6 text-orange-600" />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-gray-200">
                  <p className="text-xs text-gray-500">
                    Assigned {new Date(assignment.assigned_at).toLocaleDateString('en-IN')}
                  </p>
                  <button className="flex items-center gap-2 px-3 py-1.5 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors text-sm font-medium">
                    View Details
                    <Eye className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Receipt Modal */}
      {showAddReceiptModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full my-8">
            <div className="p-6">
              <h3 className="text-2xl font-bold text-gray-800 mb-2">Add Entry</h3>
              <p className="text-sm text-gray-600 mb-6">
                Supplier: <strong>{receiptForm.supplier_name}</strong>
              </p>

              <form onSubmit={handleSubmitReceipt} className="space-y-6">
                {/* Items */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <label className="block text-sm font-medium text-gray-700">Items *</label>
                    <button
                      type="button"
                      onClick={addItemToReceipt}
                      className="flex items-center gap-2 px-3 py-1 bg-orange-100 text-orange-700 rounded-lg hover:bg-orange-200 transition-colors text-sm"
                    >
                      <Plus className="w-4 h-4" />
                      Add Item
                    </button>
                  </div>

                  <div className="space-y-3 max-h-96 overflow-y-auto">
                    {receiptForm.items.map((item, index) => (
                      <div key={index} className="flex gap-2 items-start p-3 bg-gray-50 rounded-lg">
                        <div className="flex-1 grid grid-cols-4 gap-2">
                          <input
                            type="text"
                            required
                            value={item.item_name}
                            onChange={(e) => updateReceiptItem(index, 'item_name', e.target.value)}
                            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-500"
                            placeholder="Item name"
                          />
                          <input
                            type="number"
                            required
                            step="0.01"
                            min="0.01"
                            value={item.quantity || ''}
                            onChange={(e) => updateReceiptItem(index, 'quantity', parseFloat(e.target.value))}
                            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-500"
                            placeholder="Quantity"
                          />
                          <select
                            value={item.unit}
                            onChange={(e) => updateReceiptItem(index, 'unit', e.target.value)}
                            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-500"
                          >
                            {UNITS.map((unit) => (
                              <option key={unit} value={unit}>
                                {unit}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            required
                            step="0.01"
                            min="0.01"
                            value={item.price_per_unit || ''}
                            onChange={(e) => updateReceiptItem(index, 'price_per_unit', parseFloat(e.target.value))}
                            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-500"
                            placeholder="Price/unit"
                          />
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <p className="text-sm font-semibold text-gray-800 min-w-[80px] text-right">
                            ₹{((item.quantity || 0) * (item.price_per_unit || 0)).toFixed(2)}
                          </p>
                          <button
                            type="button"
                            onClick={() => removeReceiptItem(index)}
                            className="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Payment Mode */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Payment Mode *</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['cash', 'credit', 'upi'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setReceiptForm({ ...receiptForm, payment_mode: mode })}
                        className={`py-2 px-4 rounded-lg font-medium transition-colors ${
                          receiptForm.payment_mode === mode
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
                  <label className="block text-sm font-medium text-gray-700 mb-2">Notes (Optional)</label>
                  <textarea
                    value={receiptForm.notes}
                    onChange={(e) => setReceiptForm({ ...receiptForm, notes: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                    placeholder="Add any notes..."
                    rows={2}
                  />
                </div>

                {/* Total */}
                <div className="bg-orange-50 rounded-lg p-4 border border-orange-200">
                  <div className="flex justify-between items-center">
                    <span className="text-gray-700 font-medium">Total Amount:</span>
                    <span className="text-2xl font-bold text-orange-600">
                      ₹
                      {receiptForm.items
                        .reduce((sum, item) => sum + ((item.quantity || 0) * (item.price_per_unit || 0)), 0)
                        .toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Warning */}
                <div className="bg-yellow-50 rounded-lg p-4 border border-yellow-200">
                  <p className="text-sm text-yellow-800">
                    <AlertCircle className="w-4 h-4 inline mr-1" />
                    <strong>Important:</strong> Once submitted, this entry cannot be edited or deleted. Please verify all details before submitting.
                  </p>
                </div>

                <div className="flex gap-3">
                  <button
                    type="submit"
                    disabled={loading || receiptForm.items.length === 0}
                    className="flex-1 bg-orange-600 text-white py-3 rounded-lg font-semibold hover:bg-orange-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loading ? 'Submitting...' : 'Submit Entry'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddReceiptModal(false);
                      setReceiptForm({
                        supplier_id: '',
                        supplier_name: '',
                        payment_mode: 'cash',
                        notes: '',
                        items: []
                      });
                    }}
                    disabled={loading}
                    className="flex-1 bg-gray-200 text-gray-800 py-3 rounded-lg font-semibold hover:bg-gray-300 transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Transaction Details Modal */}
      {showTransactionDetailsModal && selectedTransaction && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h3 className="text-2xl font-bold text-gray-800">Transaction Details</h3>
                  <p className="text-sm text-gray-600 mt-1">Receipt #{selectedTransaction.receipt_number}</p>
                </div>
                <button
                  onClick={() => setShowTransactionDetailsModal(false)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="space-y-4">
                <div className="bg-gray-50 rounded-lg p-4">
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-gray-600 mb-1">Date</p>
                      <p className="font-semibold text-gray-800">
                        {new Date(selectedTransaction.receipt_date).toLocaleDateString('en-IN')}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-600 mb-1">Payment Mode</p>
                      <span
                        className={`inline-block px-2 py-1 rounded-full text-xs font-medium ${
                          selectedTransaction.payment_mode === 'cash'
                            ? 'bg-green-100 text-green-800'
                            : selectedTransaction.payment_mode === 'credit'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {selectedTransaction.payment_mode}
                      </span>
                    </div>
                    <div className="col-span-2">
                      <p className="text-gray-600 mb-1">Total Amount</p>
                      <p className="font-bold text-2xl text-orange-600">
                        ₹{selectedTransaction.total_amount.toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>

                  {selectedTransaction.notes && (
                    <div className="mt-4 pt-4 border-t">
                      <p className="text-gray-600 mb-1 text-sm">Notes</p>
                      <p className="text-gray-800">{selectedTransaction.notes}</p>
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="font-semibold text-gray-800 mb-3">Items</h4>
                  <div className="space-y-2">
                    {selectedTransaction.items && selectedTransaction.items.length > 0 ? (
                      selectedTransaction.items.map((item, index) => (
                        <div key={index} className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                          <div>
                            <p className="font-medium text-gray-800">{item.item_name}</p>
                            <p className="text-sm text-gray-600">
                              {item.quantity} {item.unit} × ₹{item.price_per_unit}
                            </p>
                          </div>
                          <p className="font-semibold text-gray-800">₹{item.total_price.toFixed(2)}</p>
                        </div>
                      ))
                    ) : (
                      <p className="text-gray-500 text-center py-4">No items found</p>
                    )}
                  </div>
                </div>

                <div className="bg-green-50 rounded-lg p-4 border border-green-200">
                  <p className="text-sm text-green-800 flex items-center gap-2">
                    <CheckCircle className="w-4 h-4" />
                    This entry has been successfully added to the supplier's ledger and is visible to admin.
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