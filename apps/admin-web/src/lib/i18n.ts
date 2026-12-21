import { cookies } from "next/headers";

export type Lang = "en" | "ar";
export const LANG_COOKIE = "wos_lang";

const en = {
  appName: "Water OS",
  nav: { overview: "Overview", customers: "Customers", orders: "Orders", bottles: "Bottle ledger" },
  switchTo: "العربية",
  signOut: "Sign out",
  login: {
    title: "Sign in to Water OS",
    company: "Company ID",
    email: "Email",
    password: "Password",
    submit: "Sign in",
    error: "Wrong company, email or password.",
    demo: "Demo: company saraab, owner@saraab.test, WaterOS-demo-2026",
  },
  overview: {
    planned: "Orders planned today",
    delivered: "Delivered today",
    failed: "Failed today",
    bottles: "Bottles with customers",
    collected: "Empties collected today",
    customers: "Active customers",
    revenue: "Delivered value today",
    byStatus: "Today's orders by status",
    none: "No orders for today yet.",
  },
  customers: {
    search: "Search name, phone or code",
    add: "Add customer",
    name: "Name",
    nameAr: "Name in Arabic",
    type: "Type",
    phone: "Phone",
    email: "Email",
    address: "Address",
    area: "Area",
    depot: "Depot",
    held: "Bottles held",
    code: "Code",
    save: "Save customer",
    empty: "No customers match.",
    balances: "Bottle balance",
    recentOrders: "Recent orders",
    recentMovements: "Ledger history",
  },
  types: { household: "Household", corporate: "Corporate", hotel: "Hotel", distributor: "Distributor" },
  orders: {
    new: "New order",
    number: "Order",
    customer: "Customer",
    channel: "Channel",
    date: "Delivery date",
    slot: "Slot",
    qty: "Qty",
    total: "Total",
    status: "Status",
    all: "All",
    create: "Create order",
    items: "Items",
    product: "Product",
    price: "Unit price",
    empty: "No orders match.",
    deliver: "Record delivery",
    deliveredFull: "Full delivered",
    collectedEmpty: "Empties collected",
    confirm: "Confirm delivery",
    markAs: "Mark as",
    ledger: "Ledger entries from this order",
    notes: "Notes",
  },
  channels: { whatsapp: "WhatsApp", app: "Customer app", call_centre: "Call centre", recurring: "Recurring", corporate: "Corporate", manual: "Manual" },
  statuses: { new: "New", scheduled: "Scheduled", out_for_delivery: "Out for delivery", delivered: "Delivered", failed: "Failed", cancelled: "Cancelled" },
  movements: { delivered_full: "Full delivered", collected_empty: "Empty collected", damaged: "Damaged", lost: "Lost", adjustment: "Adjustment" },
  bottles: {
    title: "Where returnable bottles are",
    withCustomers: "With customers",
    deposit: "Deposits held",
    deliveredToday: "Delivered today",
    collectedToday: "Collected today",
    writtenOff: "Lost or damaged",
    balances: "Customer balances",
    movements: "Latest ledger entries",
    when: "When",
    change: "Change",
  },
  common: { back: "Back", previous: "Previous", next: "Next", page: "Page", of: "of", aed: "AED", error: "Something went wrong" },
};

type Dict = typeof en;

const ar: Dict = {
  appName: "Water OS",
  nav: { overview: "نظرة عامة", customers: "العملاء", orders: "الطلبات", bottles: "سجل القوارير" },
  switchTo: "English",
  signOut: "تسجيل الخروج",
  login: {
    title: "تسجيل الدخول إلى Water OS",
    company: "معرّف الشركة",
    email: "البريد الإلكتروني",
    password: "كلمة المرور",
    submit: "دخول",
    error: "الشركة أو البريد أو كلمة المرور غير صحيحة.",
    demo: "تجريبي: الشركة saraab، owner@saraab.test، WaterOS-demo-2026",
  },
  overview: {
    planned: "الطلبات المخططة اليوم",
    delivered: "تم توصيلها اليوم",
    failed: "لم تُسلَّم اليوم",
    bottles: "القوارير لدى العملاء",
    collected: "الفوارغ المستلمة اليوم",
    customers: "العملاء النشطون",
    revenue: "قيمة التوصيلات اليوم",
    byStatus: "طلبات اليوم حسب الحالة",
    none: "لا توجد طلبات لليوم بعد.",
  },
  customers: {
    search: "ابحث بالاسم أو الهاتف أو الرمز",
    add: "إضافة عميل",
    name: "الاسم",
    nameAr: "الاسم بالعربية",
    type: "النوع",
    phone: "الهاتف",
    email: "البريد الإلكتروني",
    address: "العنوان",
    area: "المنطقة",
    depot: "المستودع",
    held: "القوارير لديه",
    code: "الرمز",
    save: "حفظ العميل",
    empty: "لا يوجد عملاء مطابقون.",
    balances: "رصيد القوارير",
    recentOrders: "أحدث الطلبات",
    recentMovements: "سجل الحركات",
  },
  types: { household: "منزلي", corporate: "شركة", hotel: "فندق", distributor: "موزع" },
  orders: {
    new: "طلب جديد",
    number: "الطلب",
    customer: "العميل",
    channel: "القناة",
    date: "تاريخ التوصيل",
    slot: "الموعد",
    qty: "الكمية",
    total: "الإجمالي",
    status: "الحالة",
    all: "الكل",
    create: "إنشاء الطلب",
    items: "الأصناف",
    product: "المنتج",
    price: "سعر الوحدة",
    empty: "لا توجد طلبات مطابقة.",
    deliver: "تسجيل التوصيل",
    deliveredFull: "ممتلئة مسلّمة",
    collectedEmpty: "فوارغ مستلمة",
    confirm: "تأكيد التوصيل",
    markAs: "تغيير إلى",
    ledger: "قيود السجل من هذا الطلب",
    notes: "ملاحظات",
  },
  channels: { whatsapp: "واتساب", app: "تطبيق العميل", call_centre: "مركز الاتصال", recurring: "متكرر", corporate: "شركات", manual: "يدوي" },
  statuses: { new: "جديد", scheduled: "مجدول", out_for_delivery: "في الطريق", delivered: "تم التوصيل", failed: "لم يتم", cancelled: "ملغى" },
  movements: { delivered_full: "تسليم ممتلئة", collected_empty: "استلام فارغة", damaged: "تالفة", lost: "مفقودة", adjustment: "تسوية" },
  bottles: {
    title: "أين توجد القوارير المرتجعة",
    withCustomers: "لدى العملاء",
    deposit: "التأمينات المحتفظ بها",
    deliveredToday: "سُلّمت اليوم",
    collectedToday: "استُلمت اليوم",
    writtenOff: "مفقودة أو تالفة",
    balances: "أرصدة العملاء",
    movements: "أحدث قيود السجل",
    when: "الوقت",
    change: "التغيير",
  },
  common: { back: "رجوع", previous: "السابق", next: "التالي", page: "صفحة", of: "من", aed: "درهم", error: "حدث خطأ ما" },
};

export async function getLang(): Promise<Lang> {
  const v = (await cookies()).get(LANG_COOKIE)?.value;
  return v === "ar" ? "ar" : "en";
}

export async function getDict() {
  const lang = await getLang();
  return { lang, t: lang === "ar" ? ar : en };
}

/** Pick the Arabic field when the UI is Arabic and a translation exists. */
export function pick(lang: Lang, en: string, ar?: string | null) {
  return lang === "ar" && ar ? ar : en;
}

export function fmtNumber(lang: Lang, n: number | string) {
  return Number(n).toLocaleString(lang === "ar" ? "ar-AE-u-nu-latn" : "en-AE");
}

export function fmtMoney(lang: Lang, n: number | string) {
  return Number(n).toLocaleString(lang === "ar" ? "ar-AE-u-nu-latn" : "en-AE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
