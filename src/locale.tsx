import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type Locale = "en" | "ar";

const ar: Record<string, string> = {
  "Client Portal": "بوابة العميل",
  "Secure access for clients": "وصول آمن للعملاء",
  "Email address": "البريد الإلكتروني",
  "Password": "كلمة المرور",
  "Show password": "إظهار كلمة المرور",
  "Hide password": "إخفاء كلمة المرور",
  "Enter your password": "أدخل كلمة المرور",
  "We could not sign you in. Check your email and password and try again.": "تعذّر تسجيل الدخول. تحقق من بريدك الإلكتروني وكلمة المرور ثم حاول مرة أخرى.",
  "Signing in…": "جارٍ تسجيل الدخول…",
  "Sign In": "تسجيل الدخول",
  "Portal access required": "يلزم الوصول إلى البوابة",
  "This account is not set up for the client portal. Please contact Verdio if you need help accessing your case.": "هذا الحساب غير مهيأ لبوابة العميل. يرجى التواصل مع Verdio للمساعدة في الوصول إلى قضيتك.",
  "Sign out": "تسجيل الخروج",
  "Loading client portal": "جارٍ تحميل بوابة العميل",
  "Refresh": "تحديث",
  "Try again": "إعادة المحاولة",
  "Some information could not be loaded: {error}": "تعذّر تحميل بعض المعلومات: {error}",
  "Portal summary": "ملخص البوابة",
  "Client dashboard": "لوحة العميل",
  "Good to see you, {name}.": "سعداء بعودتك، {name}.",
  "Here’s the latest on your legal matters.": "إليك آخر المستجدات بشأن قضاياك.",
  "Active matters": "القضايا النشطة",
  "Upcoming hearings": "الجلسات القادمة",
  "Shared documents": "المستندات المشتركة",
  "An overview of cases linked to your account.": "نظرة عامة على القضايا المرتبطة بحسابك.",
  "No matters have been linked to your account yet.": "لم يتم ربط أي قضايا بحسابك بعد.",
  "Matter": "قضية",
  "Legal matter": "قضية قانونية",
  "Open": "مفتوحة",
  "On hold": "معلّقة",
  "Closed": "مغلقة",
  "Archived": "مؤرشفة",
  "Intake": "استقبال",
  "Active": "نشطة",
  "Your matters": "قضاياك",
  "Dates scheduled on your matters.": "المواعيد المحددة في قضاياك.",
  "Hearing": "جلسة",
  "There are no upcoming hearings.": "لا توجد جلسات قادمة.",
  "Documents shared with you": "المستندات التي تمت مشاركتها معك",
  "Only documents your legal team has specifically shared appear here.": "تظهر هنا فقط المستندات التي شاركها فريقك القانوني معك.",
  "Untitled document": "مستند بلا عنوان",
  "Shared {date}": "تمت المشاركة في {date}",
  "Opening": "جارٍ الفتح",
  "View": "عرض",
  "Downloading": "جارٍ التنزيل",
  "Download": "تنزيل",
  "Documents your legal team shares with you will appear here.": "ستظهر هنا المستندات التي يشاركها فريقك القانوني معك.",
  "Your information is protected through secure, role-based access.": "تُحمى معلوماتك من خلال صلاحيات وصول آمنة قائمة على الأدوار.",
  "Your matter": "قضيتك",
  "Status": "الحالة",
  "Opened": "تاريخ الفتح",
  "For a detailed update or questions about your case, please contact your legal team directly.": "للحصول على تحديث مفصل أو للاستفسار عن قضيتك، يرجى التواصل مباشرة مع فريقك القانوني.",
  "This document does not yet have a viewable file.": "لا يتوفر لهذا المستند ملف قابل للعرض بعد.",
  "The document could not be opened.": "تعذّر فتح المستند.",
  "Allow pop-ups to view documents in a new window.": "اسمح بالنوافذ المنبثقة لعرض المستندات في نافذة جديدة.",
  "This document does not yet have a downloadable file.": "لا يتوفر لهذا المستند ملف قابل للتنزيل بعد.",
  "The document could not be downloaded.": "تعذّر تنزيل المستند.",
  "document": "مستند",
  "Close": "إغلاق",
  "Client": "العميل",
  "there": "مرحبًا",
  "EMAIL_PLACEHOLDER": "name@example.com",
  "STATUS_NEUTRAL": "الحالة غير محددة",
  "Matter type": "نوع القضية",
  general: "عام",
  property: "عقارات",
  litigation: "تقاضٍ",
  corporate: "شركات",
  criminal_defence: "دفاع جنائي",
  other: "أخرى",
};

type LocaleContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (source: string, params?: Record<string, string | number>) => string;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    try {
      return localStorage.getItem("verdio-client-locale") === "ar" ? "ar" : "en";
    } catch {
      return "en";
    }
  });

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
    document.documentElement.classList.toggle("locale-ar", locale === "ar");
    document.title = locale === "ar" ? "بوابة العميل | Verdio" : "Verdio Client Portal";
    try {
      localStorage.setItem("verdio-client-locale", locale);
    } catch {
      // Locale still works for this session if storage is unavailable.
    }
  }, [locale]);

  const setLocale = useCallback((next: Locale) => setLocaleState(next), []);
  const t = useCallback((source: string, params?: Record<string, string | number>) => {
    let output = locale === "ar" ? (ar[source] ?? source) : source;
    for (const [name, value] of Object.entries(params ?? {})) {
      output = output.replaceAll(`{${name}}`, String(value));
    }
    return output;
  }, [locale]);

  return <LocaleContext.Provider value={{ locale, setLocale, t }}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const value = useContext(LocaleContext);
  if (!value) throw new Error("useLocale must be used within LocaleProvider");
  return value;
}
