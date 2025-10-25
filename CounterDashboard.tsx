import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { localDB as supabase, Product, ShopConfig } from '../lib/localdb';
import { 
  ShoppingCart, LogOut, Search, Trash2, Plus, Minus, Printer, 
  UserCircle, Home, Package, Menu, X, ChevronDown, Calendar, ClipboardList
} from 'lucide-react';
import CounterInventory from './counter/CounterInventory';
import CounterDailyEntry from './counter/CounterDailyEntry'; // ✅ ADDED THIS IMPORT

interface CartItem {
  product: Product;
  quantity: number;
  unit: 'piece' | 'gram' | 'kg' | 'liter';
  actualQuantity: number;
}

interface CustomerInfo {
  name: string;
  phone: string;
}

export default function CounterDashboard() {
  const { user, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<'pos' | 'inventory' | 'dailyEntry' | 'profile'>('pos'); // ✅ ADDED 'dailyEntry'
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [shopConfig, setShopConfig] = useState<ShopConfig | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo>({ name: '', phone: '' });
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [gstDisplayMode, setGstDisplayMode] = useState<'separate' | 'included'>('separate');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'upi'>('cash');
  const [showBillModal, setShowBillModal] = useState(false);
  const [currentBill, setCurrentBill] = useState<any>(null);
  const [showUnitModal, setShowUnitModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [unitInput, setUnitInput] = useState({ quantity: 1, unit: 'piece' as 'piece' | 'gram' | 'kg' | 'liter' });

  useEffect(() => {
    loadShopConfig();
    loadProducts();
  }, []);

  const loadShopConfig = async () => {
    const result = await supabase.executeQuery('SELECT * FROM shop_config LIMIT 1');
    if (result.success && result.data && result.data.length > 0) {
      setShopConfig(result.data[0] as ShopConfig);
    }
  };

  const loadProducts = async () => {
    const result = await supabase.getAllProducts();
    if (result.success && result.products) {
      setProducts(result.products as Product[]);
    }
  };

  const openUnitModal = (product: Product) => {
    setSelectedProduct(product);
    setUnitInput({ quantity: 1, unit: 'piece' });
    setShowUnitModal(true);
  };

  const addToCartWithUnit = () => {
    if (!selectedProduct) return;

    let finalQuantity = unitInput.quantity;
    let actualQuantity = unitInput.quantity;

    if (unitInput.unit === 'gram') {
      finalQuantity = unitInput.quantity / 1000;
      actualQuantity = unitInput.quantity;
    } else if (unitInput.unit === 'kg') {
      finalQuantity = unitInput.quantity;
      actualQuantity = unitInput.quantity;
    } else if (unitInput.unit === 'liter') {
      finalQuantity = unitInput.quantity;
      actualQuantity = unitInput.quantity;
    }

    const existingItem = cart.find(
      item => item.product.id === selectedProduct.id && item.unit === unitInput.unit
    );

    if (existingItem) {
      setCart(cart.map(item =>
        item.product.id === selectedProduct.id && item.unit === unitInput.unit
          ? { 
              ...item, 
              quantity: item.quantity + finalQuantity,
              actualQuantity: item.actualQuantity + actualQuantity
            }
          : item
      ));
    } else {
      setCart([...cart, { 
        product: selectedProduct, 
        quantity: finalQuantity,
        unit: unitInput.unit,
        actualQuantity: actualQuantity
      }]);
    }

    setShowUnitModal(false);
    setSelectedProduct(null);
  };

  const updateQuantity = (productId: string, unit: string, change: number) => {
    setCart(cart.map(item => {
      if (item.product.id === productId && item.unit === unit) {
        const newActualQty = item.actualQuantity + change;
        if (newActualQty <= 0) return item;

        let newQty = newActualQty;
        if (unit === 'gram') {
          newQty = newActualQty / 1000;
        }

        return {
          ...item,
          quantity: newQty,
          actualQuantity: newActualQty
        };
      }
      return item;
    }).filter(item => item.actualQuantity > 0));
  };

  const removeFromCart = (productId: string, unit: string) => {
    setCart(cart.filter(item => !(item.product.id === productId && item.unit === unit)));
  };

  const calculateTotals = () => {
    let subtotal = 0;
    let totalGst = 0;

    cart.forEach(item => {
      const itemSubtotal = item.product.price * item.quantity;
      subtotal += itemSubtotal;
    });

    const discountAmount = (subtotal * discountPercent) / 100;
    const subtotalAfterDiscount = subtotal - discountAmount;

    cart.forEach(item => {
      const itemSubtotal = item.product.price * item.quantity;
      const proportionalDiscount = (itemSubtotal / subtotal) * discountAmount;
      const discountedItemSubtotal = itemSubtotal - proportionalDiscount;
      const itemGst = (discountedItemSubtotal * item.product.gst_rate) / 100;
      totalGst += itemGst;
    });

    const total = subtotalAfterDiscount + totalGst;

    return {
      subtotal,
      discount: discountAmount,
      subtotalAfterDiscount,
      gst: totalGst,
      total
    };
  };

  const handleCheckout = async () => {
    if (cart.length === 0) {
      alert('Cart is empty');
      return;
    }

    if (!user) return;

    const totals = calculateTotals();

    try {
      const transactionData = {
        counter_user_id: user.id,
        customer_name: customerInfo.name || 'Walk-in Customer',
        customer_phone: customerInfo.phone || '',
        subtotal: totals.subtotal,
        discount_amount: totals.discount,
        gst_amount: totals.gst,
        total_amount: totals.total,
        payment_method: paymentMethod,
        items: cart.map(item => ({
          product_id: item.product.id,
          product_name: item.product.name,
          quantity: item.quantity,
          unit_price: item.product.price,
          gst_rate: item.product.gst_rate,
          current_stock: item.product.stock_quantity
        }))
      };

      const result = await supabase.createTransaction(transactionData);

      if (result.success) {
        setCurrentBill({
          billNumber: result.billNumber,
          items: cart,
          totals,
          customer: customerInfo.name ? customerInfo : { name: 'Walk-in Customer', phone: '' },
          paymentMethod,
          cashier: user.full_name,
          date: new Date(),
          gstDisplayMode
        });
        setShowBillModal(true);
        
        setCart([]);
        setCustomerInfo({ name: '', phone: '' });
        setDiscountPercent(0);
        
        await loadProducts();
      } else {
        alert('Failed to process transaction: ' + result.error);
      }
    } catch (error: any) {
      alert('Error processing transaction: ' + error.message);
    }
  };

  const handlePrint = () => {
    const printContent = document.getElementById('bill-print-content');
    if (!printContent) return;

    const printWindow = window.open('', '', 'width=800,height=600');
    if (!printWindow) return;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Bill - ${currentBill?.billNumber}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: 'Courier New', monospace; font-size: 11px; line-height: 1.3; padding: 10px; }
          .bill-header { text-align: center; margin-bottom: 12px; border-bottom: 1px dashed #000; padding-bottom: 8px; }
          .shop-name { font-size: 16px; font-weight: bold; margin-bottom: 4px; }
          .shop-details { font-size: 9px; margin: 1px 0; }
          .invoice-title { font-size: 13px; font-weight: bold; margin-top: 6px; letter-spacing: 1px; }
          .bill-info { margin: 10px 0; font-size: 10px; }
          .info-row { display: flex; justify-content: space-between; margin: 2px 0; }
          .customer-section { margin: 10px 0; padding: 8px 0; border-top: 1px dashed #000; border-bottom: 1px dashed #000; }
          .section-title { font-weight: bold; margin-bottom: 4px; font-size: 10px; }
          .items-table { width: 100%; border-collapse: collapse; margin: 10px 0; }
          .items-table th { border-bottom: 1px solid #000; padding: 4px 2px; font-size: 10px; font-weight: bold; }
          .items-table td { padding: 4px 2px; border-bottom: 1px dashed #ddd; font-size: 10px; }
          .item-name { font-weight: bold; }
          .item-details { font-size: 8px; color: #666; }
          .totals-section { margin-top: 10px; padding-top: 8px; border-top: 1px solid #000; }
          .total-row { display: flex; justify-content: space-between; margin: 3px 0; font-size: 10px; }
          .grand-total { font-size: 13px; font-weight: bold; margin-top: 6px; padding-top: 6px; border-top: 1px solid #000; }
          .payment-info { text-align: center; margin: 10px 0; padding: 8px 0; border-top: 1px dashed #000; border-bottom: 1px dashed #000; font-size: 11px; }
          .footer { text-align: center; margin-top: 12px; font-size: 9px; }
          .footer-line { margin: 2px 0; }
          @media print {
            body { padding: 0; }
            @page { margin: 5mm; }
          }
        </style>
      </head>
      <body>
        ${printContent.innerHTML}
      </body>
      </html>
    `);

    printWindow.document.close();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 250);
  };

  const filteredProducts = products.filter(p =>
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totals = calculateTotals();

  return (
    <div className="h-screen flex bg-gray-50 overflow-hidden">
      {/* Sidebar */}
      <div className={`${sidebarOpen ? 'w-64' : 'w-20'} bg-gradient-to-b from-orange-600 to-orange-700 text-white transition-all duration-300 flex flex-col flex-shrink-0`}>
        <div className="p-4 border-b border-orange-500">
          <div className="flex items-center justify-between">
            {sidebarOpen && (
              <div>
                <h1 className="text-xl font-bold">Counter</h1>
                <p className="text-xs text-orange-200">{user?.full_name}</p>
              </div>
            )}
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-2 hover:bg-orange-500 rounded-lg transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-2">
          <button
            onClick={() => setActiveTab('pos')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
              activeTab === 'pos'
                ? 'bg-white text-orange-600'
                : 'hover:bg-orange-500'
            }`}
          >
            <ShoppingCart className="w-5 h-5 flex-shrink-0" />
            {sidebarOpen && <span className="font-medium">Point of Sale</span>}
          </button>

          <button
            onClick={() => setActiveTab('inventory')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
              activeTab === 'inventory'
                ? 'bg-white text-orange-600'
                : 'hover:bg-orange-500'
            }`}
          >
            <Package className="w-5 h-5 flex-shrink-0" />
            {sidebarOpen && <span className="font-medium">Inventory</span>}
          </button>

          {/* ✅ ADDED DAILY ENTRY TAB */}
          <button
            onClick={() => setActiveTab('dailyEntry')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
              activeTab === 'dailyEntry'
                ? 'bg-white text-orange-600'
                : 'hover:bg-orange-500'
            }`}
          >
            <ClipboardList className="w-5 h-5 flex-shrink-0" />
            {sidebarOpen && <span className="font-medium">Daily Entry</span>}
          </button>

          <button
            onClick={() => setActiveTab('profile')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
              activeTab === 'profile'
                ? 'bg-white text-orange-600'
                : 'hover:bg-orange-500'
            }`}
          >
            <UserCircle className="w-5 h-5 flex-shrink-0" />
            {sidebarOpen && <span className="font-medium">Profile</span>}
          </button>
        </nav>

        <div className="p-4 border-t border-orange-500">
          <button
            onClick={signOut}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-orange-500 transition-colors"
          >
            <LogOut className="w-5 h-5 flex-shrink-0" />
            {sidebarOpen && <span className="font-medium">Logout</span>}
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {activeTab === 'pos' && (
          <div className="flex-1 flex overflow-hidden">
            {/* Products Section */}
            <div className="flex-1 flex flex-col bg-white overflow-hidden">
              <div className="p-6 border-b border-gray-200 flex-shrink-0">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                  <input
                    type="text"
                    placeholder="Search products..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6">
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                  {filteredProducts.map(product => (
                    <button
                      key={product.id}
                      onClick={() => openUnitModal(product)}
                      disabled={product.stock_quantity <= 0}
                      className={`p-4 rounded-xl border-2 transition-all text-left ${
                        product.stock_quantity <= 0
                          ? 'border-gray-200 bg-gray-50 cursor-not-allowed opacity-50'
                          : 'border-orange-200 hover:border-orange-400 hover:shadow-lg bg-white'
                      }`}
                    >
                      <div className="flex flex-col h-full">
                        <div className="flex-1">
                          <h3 className="font-semibold text-gray-800 mb-1 line-clamp-2">
                            {product.name}
                          </h3>
                          <p className="text-xs text-gray-500 mb-2">{product.category}</p>
                          <p className="text-lg font-bold text-orange-600">
                            ₹{product.price.toFixed(2)}
                          </p>
                        </div>
                        <div className="mt-2 pt-2 border-t border-gray-200">
                          <p className={`text-xs font-medium ${
                            product.stock_quantity <= 10
                              ? 'text-red-600'
                              : 'text-green-600'
                          }`}>
                            {product.stock_quantity <= 0
                              ? 'Out of Stock'
                              : `Stock: ${product.stock_quantity}`}
                          </p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>

                {filteredProducts.length === 0 && (
                  <div className="text-center py-12">
                    <Package className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                    <p className="text-gray-500">No products found</p>
                  </div>
                )}
              </div>
            </div>

            {/* Cart Section */}
            <div className="w-96 bg-gray-50 border-l border-gray-200 flex flex-col">
              <div className="p-6 bg-orange-600 text-white flex-shrink-0">
                <h2 className="text-xl font-bold mb-2">Current Bill</h2>
                <p className="text-sm text-orange-100">
                  {cart.length} {cart.length === 1 ? 'item' : 'items'}
                </p>
              </div>

              <div className="flex-1 overflow-y-auto p-4">
                {/* Customer Info */}
                <div className="mb-4 space-y-2">
                  <input
                    type="text"
                    placeholder="Customer Name (Optional)"
                    value={customerInfo.name}
                    onChange={(e) => setCustomerInfo({ ...customerInfo, name: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-500"
                  />
                  <input
                    type="tel"
                    placeholder="Phone Number (Optional)"
                    value={customerInfo.phone}
                    onChange={(e) => setCustomerInfo({ ...customerInfo, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                {/* Cart Items */}
                <div className="space-y-2">
                  {cart.map((item, index) => {
                    const itemTotal = item.product.price * item.quantity;
                    return (
                      <div key={`${item.product.id}-${item.unit}-${index}`} className="bg-white rounded-lg p-3 border border-gray-200">
                        <div className="flex justify-between items-start mb-2">
                          <div className="flex-1">
                            <h4 className="font-semibold text-gray-800 text-sm">
                              {item.product.name}
                            </h4>
                            <p className="text-xs text-gray-500">
                              ₹{item.product.price.toFixed(2)} × {' '}
                              {item.unit === 'gram' ? `${item.actualQuantity}g` : 
                               item.unit === 'kg' ? `${item.actualQuantity}kg` :
                               item.unit === 'liter' ? `${item.actualQuantity}L` :
                               `${item.actualQuantity} pcs`}
                            </p>
                          </div>
                          <button
                            onClick={() => removeFromCart(item.product.id, item.unit)}
                            className="text-red-500 hover:text-red-700 p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => updateQuantity(item.product.id, item.unit, item.unit === 'gram' ? -50 : -1)}
                              className="w-7 h-7 flex items-center justify-center bg-gray-200 rounded hover:bg-gray-300"
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                            <span className="text-sm font-medium w-12 text-center">
                              {item.unit === 'gram' ? `${item.actualQuantity}g` : 
                               item.unit === 'kg' ? `${item.actualQuantity}kg` :
                               item.unit === 'liter' ? `${item.actualQuantity}L` :
                               item.actualQuantity}
                            </span>
                            <button
                              onClick={() => updateQuantity(item.product.id, item.unit, item.unit === 'gram' ? 50 : 1)}
                              className="w-7 h-7 flex items-center justify-center bg-orange-600 text-white rounded hover:bg-orange-700"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                          <p className="font-semibold text-gray-800">
                            ₹{itemTotal.toFixed(2)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {cart.length === 0 && (
                  <div className="text-center py-12">
                    <ShoppingCart className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                    <p className="text-gray-500">Cart is empty</p>
                    <p className="text-sm text-gray-400 mt-1">Add products to start billing</p>
                  </div>
                )}
              </div>

              {/* Discount and Payment */}
              {cart.length > 0 && (
                <div className="p-4 bg-white border-t border-gray-200 flex-shrink-0">
                  <div className="space-y-3">
                    {/* Discount */}
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Discount %
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={discountPercent}
                        onChange={(e) => setDiscountPercent(Number(e.target.value))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-500"
                      />
                    </div>

                    {/* Payment Method */}
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-2">
                        Payment Method
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {(['cash', 'card', 'upi'] as const).map(method => (
                          <button
                            key={method}
                            onClick={() => setPaymentMethod(method)}
                            className={`py-2 px-3 rounded-lg text-sm font-medium transition-colors ${
                              paymentMethod === method
                                ? 'bg-orange-600 text-white'
                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                          >
                            {method.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* GST Display Mode */}
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-2">
                        GST Display
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {(['separate', 'included'] as const).map(mode => (
                          <button
                            key={mode}
                            onClick={() => setGstDisplayMode(mode)}
                            className={`py-2 px-3 rounded-lg text-sm font-medium transition-colors ${
                              gstDisplayMode === mode
                                ? 'bg-orange-600 text-white'
                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                          >
                            {mode === 'separate' ? 'Separate' : 'Included'}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Totals */}
                    <div className="pt-3 border-t border-gray-200 space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Subtotal:</span>
                        <span className="font-medium">₹{totals.subtotal.toFixed(2)}</span>
                      </div>
                      {discountPercent > 0 && (
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-600">Discount ({discountPercent}%):</span>
                          <span className="font-medium text-red-600">-₹{totals.discount.toFixed(2)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">GST:</span>
                        <span className="font-medium">₹{totals.gst.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-lg font-bold pt-2 border-t border-gray-300">
                        <span>Total:</span>
                        <span className="text-orange-600">₹{totals.total.toFixed(2)}</span>
                      </div>
                    </div>

                    {/* Checkout Button */}
                    <button
                      onClick={handleCheckout}
                      className="w-full bg-orange-600 text-white py-3 rounded-lg font-semibold hover:bg-orange-700 transition-colors flex items-center justify-center gap-2"
                    >
                      <ShoppingCart className="w-5 h-5" />
                      Complete Sale
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'inventory' && (
          <CounterInventory />
        )}

        {/* ✅ ADDED DAILY ENTRY CONTENT */}
        {activeTab === 'dailyEntry' && (
          <CounterDailyEntry />
        )}

        {activeTab === 'profile' && (
          <div className="flex-1 overflow-y-auto p-6">
            <div className="max-w-2xl mx-auto">
              <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
                <h2 className="text-2xl font-bold text-gray-800 mb-6">Profile</h2>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-1">Name</label>
                    <p className="text-lg font-semibold text-gray-800">{user?.full_name}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-1">Email</label>
                    <p className="text-lg font-semibold text-gray-800">{user?.email}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-1">Role</label>
                    <p className="text-lg font-semibold text-gray-800">{user?.role}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Unit Selection Modal */}
      {showUnitModal && selectedProduct && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-bold text-gray-800">Add to Cart</h3>
                <button
                  onClick={() => setShowUnitModal(false)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="mb-6">
                <h4 className="font-semibold text-gray-800 mb-2">{selectedProduct.name}</h4>
                <p className="text-sm text-gray-600">
                  Price: ₹{selectedProduct.price.toFixed(2)}/unit
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  Available: {selectedProduct.stock_quantity} units
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Select Unit
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {(['piece', 'gram', 'kg', 'liter'] as const).map(unit => (
                      <button
                        key={unit}
                        onClick={() => setUnitInput({ ...unitInput, unit, quantity: 1 })}
                        className={`py-2 px-3 rounded-lg text-sm font-medium transition-colors ${
                          unitInput.unit === unit
                            ? 'bg-orange-600 text-white'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                      >
                        {unit === 'piece' ? 'Pcs' : unit === 'gram' ? 'g' : unit === 'kg' ? 'Kg' : 'L'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Quantity ({unitInput.unit === 'piece' ? 'pieces' : unitInput.unit})
                  </label>
                  <input
                    type="number"
                    min="1"
                    step={unitInput.unit === 'gram' ? '50' : '1'}
                    value={unitInput.quantity}
                    onChange={(e) => setUnitInput({ ...unitInput, quantity: Number(e.target.value) })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                    autoFocus
                  />
                </div>

                <div className="bg-orange-50 p-3 rounded-lg">
                  <p className="text-sm text-gray-600">Total Price:</p>
                  <p className="text-2xl font-bold text-orange-600">
                    ₹{(selectedProduct.price * (unitInput.unit === 'gram' ? unitInput.quantity / 1000 : unitInput.quantity)).toFixed(2)}
                  </p>
                </div>
              </div>

              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setShowUnitModal(false)}
                  className="flex-1 bg-gray-200 text-gray-800 py-3 rounded-lg font-semibold hover:bg-gray-300 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={addToCartWithUnit}
                  className="flex-1 bg-orange-600 text-white py-3 rounded-lg font-semibold hover:bg-orange-700 transition-colors"
                >
                  Add to Cart
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bill Print Modal */}
      {showBillModal && currentBill && (
        <>
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-xl shadow-2xl max-w-md w-full">
              <div className="p-6">
                <h2 className="text-xl font-bold text-gray-800 mb-4">✅ Sale Completed!</h2>
                <p className="text-gray-600 mb-6">Bill #{currentBill.billNumber}</p>
                
                <div className="flex gap-3">
                  <button
                    onClick={handlePrint}
                    className="flex-1 flex items-center justify-center gap-2 bg-orange-600 text-white py-3 rounded-lg font-semibold hover:bg-orange-700 transition-colors"
                  >
                    <Printer className="w-5 h-5" />
                    Print Bill
                  </button>
                  <button
                    onClick={() => setShowBillModal(false)}
                    className="flex-1 bg-gray-200 text-gray-800 py-3 rounded-lg font-semibold hover:bg-gray-300 transition-colors"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: 'none' }}>
            <div id="bill-print-content">
              <div className="bill-header">
                <div className="shop-name">{shopConfig?.shop_name || 'AECBYTE POSH'}</div>
                {shopConfig?.address && <div className="shop-details">{shopConfig.address}</div>}
                {shopConfig?.phone && <div className="shop-details">Phone: {shopConfig.phone}</div>}
                {shopConfig?.gstin && <div className="shop-details">GSTIN: {shopConfig.gstin}</div>}
                <div className="invoice-title">TAX INVOICE</div>
              </div>

              <div className="bill-info">
                <div className="info-row">
                  <span>Bill No:</span>
                  <strong>{currentBill.billNumber}</strong>
                </div>
                <div className="info-row">
                  <span>Date:</span>
                  <span>{currentBill.date.toLocaleDateString('en-IN')}</span>
                </div>
                <div className="info-row">
                  <span>Time:</span>
                  <span>{currentBill.date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
                <div className="info-row">
                  <span>Cashier:</span>
                  <span>{currentBill.cashier}</span>
                </div>
              </div>

              {currentBill.customer.name && currentBill.customer.name !== 'Walk-in Customer' && (
                <div className="customer-section">
                  <div className="section-title">CUSTOMER DETAILS</div>
                  <div className="info-row">
                    <span>Name:</span>
                    <strong>{currentBill.customer.name}</strong>
                  </div>
                  {currentBill.customer.phone && (
                    <div className="info-row">
                      <span>Phone:</span>
                      <span>{currentBill.customer.phone}</span>
                    </div>
                  )}
                </div>
              )}

              <table className="items-table">
                <thead>
                  <tr>
                    <th style={{ width: '45%' }}>Item</th>
                    <th style={{ width: '15%', textAlign: 'center' }}>Qty</th>
                    <th style={{ width: '20%', textAlign: 'right' }}>Rate</th>
                    <th style={{ width: '20%', textAlign: 'right' }}>Amt</th>
                  </tr>
                </thead>
                <tbody>
                  {currentBill.items.map((item: CartItem, idx: number) => {
                    const itemTotal = item.product.price * item.quantity;
                    return (
                      <tr key={idx}>
                        <td>
                          <div className="item-name">{item.product.name}</div>
                          <div className="item-details">GST @ {item.product.gst_rate}%</div>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {item.unit === 'gram' ? `${item.actualQuantity}g` : 
                           item.unit === 'kg' ? `${item.actualQuantity}kg` :
                           item.unit === 'liter' ? `${item.actualQuantity}L` :
                           `${item.actualQuantity}`}
                        </td>
                        <td style={{ textAlign: 'right' }}>₹{item.product.price.toFixed(2)}</td>
                        <td style={{ textAlign: 'right' }}>₹{itemTotal.toFixed(2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="totals-section">
                <div className="total-row">
                  <span>Subtotal:</span>
                  <span>₹{currentBill.totals.subtotal.toFixed(2)}</span>
                </div>
                {currentBill.totals.discount > 0 && (
                  <div className="total-row">
                    <span>Discount:</span>
                    <span>- ₹{currentBill.totals.discount.toFixed(2)}</span>
                  </div>
                )}
                <div className="total-row">
                  <span>GST Amount:</span>
                  <span>₹{currentBill.totals.gst.toFixed(2)}</span>
                </div>
                <div className="total-row grand-total">
                  <span>GRAND TOTAL:</span>
                  <span>₹{currentBill.totals.total.toFixed(2)}</span>
                </div>
                {currentBill.gstDisplayMode === 'included' && (
                  <div className="total-row" style={{ fontSize: '9px', color: '#666', marginTop: '4px' }}>
                    <span>(GST ₹{currentBill.totals.gst.toFixed(2)} is included in total)</span>
                  </div>
                )}
              </div>

              <div className="payment-info">
                <strong>Payment: {currentBill.paymentMethod.toUpperCase()}</strong>
              </div>

              <div className="footer">
                <div className="footer-line">Thank you for your business!</div>
                <div className="footer-line">Visit again!</div>
                <div className="footer-line" style={{ marginTop: '8px', color: '#999' }}>
                  Powered by AECBYTE POSH
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}