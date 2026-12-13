import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  HelpCircle,
  QrCode,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  Truck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function HelpPage() {
  const { isSupplier } = useAuth();

  const faqs = [
    {
      q: '1. How do I add products to my shop?',
      a: 'Go to My Products → click Add Product (or use Bulk Import to paste multiple items at once). Or even easier: when you buy from a registered supplier in Buy Products (Marketplace) and confirm delivery, StockMaster adds those products to your shop automatically!',
    },
    {
      q: '2. What is a SKU and how do I create one?',
      a: 'SKU stands for Stock Keeping Unit—a short unique code for your product, like BEV-CC-750 for Coca-Cola 750ml or GRC-TS-001 for Tata Salt 1kg. It helps search items quickly without mixing up sizes.',
    },
    {
      q: '3. How do Shopkeepers buy products & who receives Purchase Orders?',
      a: 'Open Buy Products (B2B Marketplace), choose wholesale quantities from registered suppliers, and click Place Order. The order goes directly to that Supplier’s StockMaster account (Incoming Orders). If your supplier is NOT on StockMaster, use Record Manual Order (External Supplier) under My Orders for internal record keeping.',
    },
    {
      q: '4. How do Suppliers accept, pack, and dispatch orders?',
      a: 'Suppliers log into their Supplier Portal → Incoming Orders → click Accept (or Reject), then Mark Packed, then Dispatch. StockMaster reserves the supplier’s wholesale stock automatically so nothing gets oversold.',
    },
    {
      q: '5. How are deliveries confirmed and how does inventory increase?',
      a: 'Once the physical goods reach your shop, open My Orders & Deliveries and click Confirm Delivery. StockMaster automatically adds the received quantity to My Stock and updates the Weighted Average Cost—and prevents double-counting if clicked twice.',
    },
    {
      q: '6. How do customers pay & which account receives the money?',
      a: 'Customers pay the Shopkeeper directly via Cash, Card (on your external card machine), or your shop’s own UPI QR code configured in Settings → Payment Settings. Money NEVER goes to StockMaster. Always check your UPI/bank app before clicking Payment Received.',
    },
    {
      q: '7. How do I generate and print customer bills?',
      a: 'Open Sell Products (Billing Counter / POS), add items by clicking or scanning a barcode, take Cash/UPI/Card payment, and click Complete Sale. A printable bill opens immediately supporting 58mm thermal, 80mm thermal, and A4 printers. You can also reprint past bills anytime under Customer Bills without deducting stock again.',
    },
    {
      q: '8. How is profit calculated?',
      a: 'Gross Profit = Sales Revenue − Cost of Goods Sold (COGS). Estimated Net Profit = Gross Profit − Recorded Business Expenses (electricity, rent, salaries, transport). StockMaster saves the exact cost and selling price on each bill, so future price changes never corrupt old profit reports.',
    },
  ];

  const exampleSteps = [
    'Supplier (Rajat Beverages Distributor) lists Coca-Cola 750ml with 500 bottles at ₹35 wholesale.',
    'Shopkeeper (Rajat Karyana Store) orders 50 bottles in Buy Products → Order total ₹1,750.',
    'Supplier accepts, packs, and dispatches the order.',
    'Shopkeeper clicks Confirm Delivery → Shop inventory increases by 50 bottles and sets retail price to ₹40.',
    'Walk-in customer buys 5 bottles at Sell Products (POS) → Total bill ₹200 paid directly via Cash or Shop UPI QR.',
    'StockMaster prints the bill, reduces stock to 45 bottles, records ₹175 COGS, and shows ₹25 Gross Profit!',
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Help, Guided Tour &amp; Tutorials</h1>
          <p className="page-subtitle">
            Simple, step-by-step explanations of how StockMaster runs your retail and supply workflow.
          </p>
        </div>
        <Link to={isSupplier ? '/supplier' : '/dashboard'} className="btn btn-primary">
          Back to Dashboard <ArrowRight size={16} />
        </Link>
      </div>

      {/* Real Example Guided Tour */}
      <div className="card card-body">
        <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <BookOpen size={19} color="var(--primary)" />
          Complete Business Cycle Example (Coca-Cola 750ml)
        </h2>
        <div className="grid-3">
          {exampleSteps.map((txt, idx) => (
            <div
              key={idx}
              style={{
                padding: 14,
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-color)',
                fontSize: '0.86rem',
              }}
            >
              <div style={{ fontWeight: 800, color: 'var(--primary-text)', marginBottom: 4 }}>
                Step {idx + 1}
              </div>
              <div>{txt}</div>
            </div>
          ))}
        </div>
        {!isSupplier && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
            <Link to="/marketplace" className="btn btn-secondary btn-sm">
              <ShoppingBag size={14} /> Try Buy Products
            </Link>
            <Link to="/purchase-orders" className="btn btn-secondary btn-sm">
              <Truck size={14} /> Try My Orders
            </Link>
            <Link to="/pos" className="btn btn-secondary btn-sm">
              <ShoppingCart size={14} /> Try Billing Counter (POS)
            </Link>
            <Link to="/bills" className="btn btn-secondary btn-sm">
              <Receipt size={14} /> View Customer Bills
            </Link>
            <Link to="/settings" className="btn btn-secondary btn-sm">
              <QrCode size={14} /> Configure Shop UPI ID
            </Link>
          </div>
        )}
      </div>

      {/* Plain-Language FAQs */}
      <div className="card card-body">
        <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <HelpCircle size={19} color="var(--success)" />
          Frequently Asked Questions for Shopkeepers &amp; Suppliers
        </h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {faqs.map((item) => (
            <div
              key={item.q}
              style={{
                paddingBottom: 12,
                borderBottom: '1px solid var(--border-color)',
              }}
            >
              <div style={{ fontWeight: 700, fontSize: '0.96rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={16} color="var(--success)" />
                {item.q}
              </div>
              <p style={{ marginTop: 5, color: 'var(--text-secondary)', fontSize: '0.89rem', paddingLeft: 24 }}>
                {item.a}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
