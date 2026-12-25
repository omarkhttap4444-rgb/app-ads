import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Mail,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import DeleteAccountClient from '@/components/DeleteAccountClient';
import { absoluteUrl, INDEXABLE_ROBOTS } from '@/lib/seo';

export const revalidate = 3600;
const canonicalPath = '/delete-account';

export const metadata: Metadata = {
  title: {
    absolute: 'حذف الحساب نهائياً | سوق فون',
    default: 'حذف الحساب نهائياً | سوق فون',
  },
  description:
    'صفحة حذف الحساب والبيانات الشخصية في تطبيق سوق فون (com.souqphone.app) وموقع souqphone.com وفق سياسات Google Play لحماية بيانات المستخدمين.',
  alternates: { canonical: canonicalPath },
  robots: INDEXABLE_ROBOTS,
  openGraph: {
    title: 'حذف الحساب نهائياً | سوق فون',
    description:
      'كيفية حذف حسابك وبياناتك الشخصية نهائياً من سوق فون داخل التطبيق أو عبر الويب.',
    url: absoluteUrl(canonicalPath),
    type: 'website',
  },
};

export default function DeleteAccountPage() {
  return (
    <main
      dir="rtl"
      className="min-h-screen bg-[#f6faf8] px-4 py-8 text-slate-900 sm:py-12"
    >
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 hover:text-emerald-800"
          >
            <ArrowRight className="h-4 w-4" />
            <span>العودة إلى سوق فون</span>
          </Link>
          <Link
            href="/privacy"
            className="text-xs font-semibold text-slate-500 hover:text-emerald-700"
          >
            سياسة الخصوصية
          </Link>
        </div>

        {/* Hero */}
        <section className="rounded-3xl bg-gradient-to-l from-[#064e3b] via-[#047857] to-[#059669] p-6 text-white shadow-lg sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-bold">
            <Trash2 className="h-3.5 w-3.5" />
            <span>سوق فون — com.souqphone.app</span>
          </div>
          <h1 className="mt-4 text-2xl font-black sm:text-3xl">
            حذف حسابك وبياناتك نهائياً
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-emerald-50/90">
            يمكنك حذف حسابك في سوق فون بشكل فوري ودائم من داخل تطبيق الأندرويد
            أو مباشرة عبر هذه الصفحة. عند تأكيد الحذف، يتم إزالة حسابك وبياناتك
            الشخصية من خوادمنا دون الحاجة للانتظار.
          </p>
        </section>

        {/* Interactive web self-deletion */}
        <DeleteAccountClient />

        {/* Steps inside Android app */}
        <section className="rounded-2xl border border-emerald-100 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-emerald-50 p-2 text-emerald-700">
              <Smartphone className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-extrabold text-slate-900">
              خطوات حذف الحساب من داخل تطبيق سوق فون
            </h2>
          </div>
          <ol className="mt-4 space-y-2.5 pr-5 text-sm leading-relaxed text-slate-700 list-decimal">
            <li>افتح تطبيق سوق فون وسجّل الدخول إلى حسابك.</li>
            <li>افتح القائمة الجانبية أو صفحة ملفك الشخصي ثم اختر «الإعدادات».</li>
            <li>مرّر إلى أسفل الصفحة واضغط على «حذف الحساب نهائياً».</li>
            <li>اقرأ التنبيه ثم اضغط «نعم، حذف الحساب» لتنفيذ الحذف الفوري.</li>
          </ol>
        </section>

        {/* Data disclosure per Google Play policy */}
        <section className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
              <h2 className="text-base font-extrabold text-slate-900">
                البيانات التي تُحذف فوراً
              </h2>
            </div>
            <ul className="mt-3 space-y-2 text-sm text-slate-700">
              <li>• بيانات الحساب والمصادقة (الاسم، البريد، رقم الهاتف).</li>
              <li>• الصورة الشخصية وصورة الغلاف والصور المرتبطة بحسابك.</li>
              <li>• الإعلانات والمنتجات المنشورة والمفضلة والمتابعات.</li>
              <li>• المحادثات ورموز إشعارات الأجهزة (FCM Tokens).</li>
              <li>• تفضيلات الإشعارات وملف مركز الصيانة الخاص بك.</li>
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-slate-700">
              <ShieldCheck className="h-5 w-5 text-emerald-700" />
              <h2 className="text-base font-extrabold text-slate-900">
                السجلات غير الشخصية والملاحظات
              </h2>
            </div>
            <ul className="mt-3 space-y-2 text-sm text-slate-700">
              <li>
                • لا تُحذف الطلبات أو السجلات المالية التي تخص أطرافاً أخرى؛
                تُزال منها الإشارة إلى حسابك فقط للحفاظ على حقوقهم.
              </li>
              <li>
                • إذا كان لديك اشتراك مدفوع عبر Google Play، يجب إلغاؤه من
                متجر Google Play قبل أو بعد حذف الحساب.
              </li>
              <li>
                • في حال تعذّر تسجيل الدخول يمكنك مراسلتنا عبر{' '}
                <a
                  href="mailto:support@souqphone.com"
                  className="font-bold text-emerald-700 underline"
                  dir="ltr"
                >
                  support@souqphone.com
                </a>
                .
              </li>
            </ul>
          </div>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <Mail className="h-3.5 w-3.5" />
            <span>support@souqphone.com</span>
          </span>
          <Link href="/privacy" className="font-semibold hover:text-emerald-700">
            الاطلاع على سياسة الخصوصية الكاملة
          </Link>
        </footer>
      </div>
    </main>
  );
}
