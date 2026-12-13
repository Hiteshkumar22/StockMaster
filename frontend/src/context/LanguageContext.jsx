import { createContext, useCallback, useContext, useState } from 'react';

const LanguageContext = createContext(null);
const LANG_KEY = 'stockmaster_lang';

const TRANSLATIONS = {
  en: {
    brandSub: 'Smart Retail & POS',
    dashboard: 'Shop Dashboard',
    buyProducts: 'Buy Products',
    sellProducts: 'Sell Products (Billing)',
    myOrders: 'My Orders & Deliveries',
    myStock: 'My Stock',
    myProducts: 'My Products',
    mySuppliers: 'My Suppliers',
    categories: 'Categories',
    barcode: 'Barcode Center',
    customerBills: 'Customer Bills',
    salesProfit: 'Sales, Expenses & Profit',
    alerts: 'Low Stock & Alerts',
    reports: 'Reports & Export',
    auditLogs: 'Activity Logs',
    settings: 'Settings & Payments',
    help: 'Help & Tutorials',
    supDashboard: 'Supplier Dashboard',
    supProducts: 'Wholesale Products',
    supOrders: 'Incoming Orders',
    supCustomers: 'Shopkeeper Buyers',
    supPayments: 'Payments & Settlements',
    supReports: 'Sales Reports',
  },
  hi: {
    brandSub: 'स्मार्ट रिटेल और पीओएस',
    dashboard: 'दुकान डैशबोर्ड',
    buyProducts: 'माल खरीदें (Marketplace)',
    sellProducts: 'बिलिंग काउंटर (POS)',
    myOrders: 'मेरे ऑर्डर और डिलीवरी',
    myStock: 'मेरा स्टॉक',
    myProducts: 'मेरे प्रोडक्ट्स',
    mySuppliers: 'मेरे सप्लायर्स',
    categories: 'श्रेणियां (Categories)',
    barcode: 'बारकोड सेंटर',
    customerBills: 'ग्राहक बिल इतिहास',
    salesProfit: 'बिक्री, खर्च और मुनाफा',
    alerts: 'कम स्टॉक अलर्ट',
    reports: 'रिपोर्ट और एक्सपोर्ट',
    auditLogs: 'गतिविधि लॉग',
    settings: 'सेटिंग्स और UPI पेमेंट',
    help: 'सहायता और गाइड',
    supDashboard: 'सप्लायर डैशबोर्ड',
    supProducts: 'थोक प्रोडक्ट्स (Catalog)',
    supOrders: 'दुकानदारों के ऑर्डर',
    supCustomers: 'ग्राहक दुकानदार',
    supPayments: 'पेमेंट और हिसाब',
    supReports: 'बिक्री रिपोर्ट',
  },
};

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => localStorage.getItem(LANG_KEY) || 'en');

  const setLang = useCallback((next) => {
    if (next === 'en' || next === 'hi') {
      setLangState(next);
      localStorage.setItem(LANG_KEY, next);
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'en' ? 'hi' : 'en');
  }, [lang, setLang]);

  const t = useCallback(
    (key) => TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en[key] || key,
    [lang]
  );

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider');
  return ctx;
}
