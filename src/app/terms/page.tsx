import type { Metadata } from 'next';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  ChevronLeft,
  CreditCard,
  Mail,
  Scale,
  ShoppingBag,
  Sparkles,
  Wrench,
} from 'lucide-react';
import JsonLd from '@/components/JsonLd';
import { absoluteUrl, INDEXABLE_ROBOTS } from '@/lib/seo';

export const revalidate = 3600;
const canonicalPath = '/terms';
const canonicalUrl = absoluteUrl(canonicalPath);

export const metadata: Metadata = {
  title: {
    absolute: 'الشروط والأحكام | سوق فون',
    default: 'الشروط والأحكام | سوق فون',
  },
  description:
    'شروط وأحكام استخدام تطبيق وموقع سوق فون في مصر والسعودية: الإعلانات الفردية، المتاجر والعمولات ونظام التأكيد التلقائي، الاشتراكات والإعلانات المثبتة، دليل مراكز الصيانة، وضوابط التداول الآمن.',
  alternates: { canonical: canonicalPath },
  robots: INDEXABLE_ROBOTS,
  openGraph: {
    title: 'الشروط والأحكام | سوق فون',
    description: 'شروط وأحكام استخدام منصة سوق فون وضوابط التداول الآمن والخدمات المدفوعة.',
    url: canonicalUrl,
    siteName: 'سوق فون',
    locale: 'ar_EG',
    type: 'article',
    images: [{ url: '/og.png', width: 1731, height: 909, alt: 'الشروط والأحكام - سوق فون' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'الشروط والأحكام | سوق فون',
    description: 'شروط وأحكام استخدام منصة سوق فون وضوابط التداول الآمن.',
    images: ['/og.png'],
  },
};

export default function TermsPage() {
  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: absoluteUrl('/') },
      { '@type': 'ListItem', position: 2, name: 'الشروط والأحكام', item: canonicalUrl },
    ],
  };

  const termsJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'الشروط والأحكام | سوق فون',
    url: canonicalUrl,
    inLanguage: 'ar-EG',
    description: metadata.description as string,
    publisher: {
      '@type': 'Organization',
      name: 'سوق فون',
      url: absoluteUrl('/'),
      logo: { '@type': 'ImageObject', url: absoluteUrl('/logo.png') },
    },
  };

  return (
    <main className="min-h-screen bg-[#f7f8f8] py-8 dark:bg-[#0d0d0d]">
      <JsonLd data={breadcrumb} />
      <JsonLd data={termsJsonLd} />

      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <nav className="mb-6 flex items-center gap-2 text-xs font-bold text-[#7c858a]" aria-label="مسار الصفحة">
          <Link href="/" className="transition-colors hover:text-[#078b43]">الرئيسية</Link>
          <ChevronLeft className="h-3.5 w-3.5" />
          <span aria-current="page" className="text-[#242628] dark:text-white">الشروط والأحكام</span>
        </nav>

        <article className="rounded-[24px] border border-[#e7e9ec] bg-white p-6 shadow-sm dark:border-[#343434] dark:bg-[#1a1a1a] sm:p-10">
          <div className="border-b border-[#eceeed] pb-6 dark:border-[#2e2e2e]">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#ecfdf3] px-3.5 py-1.5 text-xs font-black text-[#078b43] dark:bg-[#132c1e] dark:text-[#52d688]">
              <Scale className="h-4 w-4" />
              <span>اتفاقية الاستخدام والضوابط القانونية</span>
            </div>
            <h1 className="mt-4 text-2xl font-black text-[#242628] dark:text-white sm:text-3xl">
              شروط وأحكام استخدام سوق فون
            </h1>
            <p className="mt-2 text-xs leading-6 text-[#7c858a] dark:text-[#9ea3a7]">
              آخر تحديث: <strong className="text-[#242628] dark:text-white">ديسمبر 2026</strong> · تنطبق على جميع مستخدمي تطبيق سوق فون (
              <code className="rounded bg-[#f0f2f4] px-1.5 py-0.5 font-mono text-[11px] dark:bg-[#282828]">com.souqphone.app</code>
              ) وموقع <strong className="text-[#242628] dark:text-white">souqphone.com</strong> في جمهورية مصر العربية والمملكة العربية السعودية.
            </p>
          </div>

          {/* 1. مقدمة */}
          <section className="mt-8">
            <h2 className="text-lg font-black text-[#242628] dark:text-white sm:text-xl">1. مقدمة ونطاق المنصة</h2>
            <p className="mt-3 text-sm leading-7 text-[#565c60] dark:text-[#c7c7c7]">
              مرحباً بك في <strong className="text-[#242628] dark:text-white">&quot;سوق فون&quot;</strong>، المنصة المتخصصة لبيع وشراء الهواتف والإلكترونيات الجديدة والمستعملة.
            </p>
            <ul className="mt-2 list-disc space-y-1.5 pr-5 text-sm leading-7 text-[#565c60] dark:text-[#c7c7c7]">
              <li><strong>الإعلانات الفردية المجانية:</strong> توفر المنصة نشر إعلانات الأفراد للتواصل المباشر بين البائع والمشتري دون عمولات وساطة على الصفقات الفردية.</li>
              <li><strong>خدمات المتاجر والباقات المدفوعة:</strong> توفر المنصة خدمات اختيارية للمتاجر والترويج (اشتراكات المتاجر، الإعلانات المثبتة، باقة +10 إعلانات، وسلة طلبات المتاجر وعمولتها) وفق البنود الموضحة أدناه.</li>
              <li><strong>الأهلية:</strong> يجب ألا يقل عمر المستخدم عن <strong>18 عاماً</strong>، وتقديم بيانات حقيقية وصحيحة، ويُحظر إنشاء حسابات وهمية أو انتحال الشخصية.</li>
            </ul>
          </section>

          {/* 2. تحذير الاحتيال */}
          <section className="mt-8 rounded-2xl border border-rose-200 bg-rose-50/70 p-5 dark:border-rose-900/40 dark:bg-rose-950/20 sm:p-6">
            <div className="flex items-center gap-2 text-base font-black text-rose-700 dark:text-rose-400">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h2>2. إرشادات الأمان ومكافحة الاحتيال (للصفقات الفردية)</h2>
            </div>
            <p className="mt-2 text-xs font-semibold leading-6 text-rose-900 dark:text-rose-300">
              في الصفقات الفردية المباشرة بين المستخدمين، سوق فون منصة ربط تقنية فقط وليست طرفاً في السداد أو الشحن. حفاظاً على أموالك التزم بما يلي:
            </p>
            <ul className="mt-3 space-y-2 text-xs leading-6 text-rose-800 dark:text-rose-300">
              <li>• <strong>حظر التحويل المسبق:</strong> لا تحوّل أي مبالغ مالية مسبقاً (عربون أو شحن أو حجز) عبر المحافظ الإلكترونية أو التحويل البنكي قبل معاينة الجهاز واستلامه يداً بيد.</li>
              <li>• <strong>المعاينة والفحص:</strong> افحص الشاشة والبطارية والكاميرا والشبكة وحالة حسابات iCloud/Google وطابق الرقم التسلسلي (IMEI) مع العلبة والفاتورة.</li>
              <li>• <strong>اللقاء في مكان عام وآمن:</strong> اختر مكاناً عاماً ومزدحماً نهاراً واحذر الأسعار المنخفضة بشكل غير منطقي.</li>
            </ul>
          </section>

          {/* 3. قواعد النشر والأقسام */}
          <section className="mt-8">
            <h2 className="text-base font-black text-[#242628] dark:text-white sm:text-lg">3. قواعد النشر والأقسام المسموحة</h2>
            <p className="mt-2 text-sm leading-7 text-[#565c60] dark:text-[#c7c7c7]">
              تشمل الأقسام المعتمدة في سوق فون: <strong>الهواتف الذكية، الإكسسوارات، التابلت، السماعات، الساعات الذكية، اللابتوبات، والتقنيات الذكية</strong> فقط.
            </p>
            <ul className="mt-3 space-y-2 pr-2 text-sm leading-7 text-[#565c60] dark:text-[#c7c7c7]">
              {[
                'الالتزام بملكية الجهاز القانونية ومنع عرض أي أجهزة مسروقة أو مقلدة أو مجهولة المصدر.',
                'استخدام صور حقيقية واضحة للمنتج والإفصاح بشفافية عن الحالة وأي عيوب أو صيانة سابقة.',
                'ذكر سعر واضح ومنع تكرار الإعلانات (Spam) أو التلاعب بالتقييمات والأسعار.',
                'منح «سوق فون» ترخيصاً غير حصري ومجانياً لعرض صور ونصوص إعلاناتك ومنشوراتك داخل التطبيق والموقع ومحركات البحث لتشغيل الخدمة والترويج لإعلانك.',
              ].map((rule) => (
                <li key={rule} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-1.5 h-4 w-4 shrink-0 text-[#078b43]" />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* 4. المتاجر والخدمات المدفوعة والعمولة */}
          <section className="mt-8 space-y-4">
            <div className="rounded-2xl border border-[#e7e9ec] bg-[#fafbfb] p-5 dark:border-[#343434] dark:bg-[#202020]">
              <h2 className="flex items-center gap-2 text-base font-black text-[#242628] dark:text-white">
                <ShoppingBag className="h-5 w-5 text-[#078b43]" />
                4. المتاجر وطلبات السلة ونظام الـ 3 أيام وعمولة سوق فون
              </h2>
              <ul className="mt-2 list-disc space-y-1.5 pr-5 text-xs leading-6 text-[#565c60] dark:text-[#c7c7c7]">
                <li>يلتزم المتجر بدقة الأسعار وتوفر المخزون وتنفيذ الطلبات بالحالة الموصوفة.</li>
                <li><strong>تأكيد الاستلام:</strong> يؤكد المشتري الاستلام داخل التطبيق، وفي حال تسجيل التوصيل دون شكوى أو اعتراض خلال <strong>3 أيام</strong> يجوز تأكيد الطلب تلقائياً أو إدارياً.</li>
                <li><strong>عمولة المنصة:</strong> تستحق سوق فون العمولة المعلنة على طلبات سلة المتاجر المكتملة وفق الباقة المعتمدة، ويحق للإدارة إيقاف ميزة السلة أو تعليق المتجر عند التأخر في السداد أو تكرار شكاوى العملاء.</li>
              </ul>
            </div>

            <div className="rounded-2xl border border-[#e7e9ec] bg-[#fafbfb] p-5 dark:border-[#343434] dark:bg-[#202020]">
              <h2 className="flex items-center gap-2 text-base font-black text-[#242628] dark:text-white">
                <CreditCard className="h-5 w-5 text-[#078b43]" />
                5. الاشتراكات والإعلانات المثبتة وسياسة الاسترجاع الرقمي
              </h2>
              <ul className="mt-2 list-disc space-y-1.5 pr-5 text-xs leading-6 text-[#565c60] dark:text-[#c7c7c7]">
                <li><strong>اشتراكات المتاجر (شهر / 3 شهور):</strong> تمنح مزايا المتجر النشط؛ وعند انتهاء الاشتراك أو إلغائه يجوز تجميد إعلانات المتجر مؤقتاً حتى التجديد دون حذفها.</li>
                <li><strong>الإعلانات المثبتة (3 / 7 / 14 / 30 يوماً) وباقة (+10 إعلانات):</strong> خدمات رقمية فورية تُفعّل فور تأكيد الدفع عبر Paymob أو الاعتماد الإداري.</li>
                <li><strong>الاسترجاع الرقمي:</strong> لا تُسترد رسوم الاشتراكات أو التثبيت بعد التفعيل إلا في حال عطل تقني مؤكد من المنصة حال دون تقديم الخدمة، ويحق للإدارة إزالة أي إعلان مثبت مخالف للشروط دون تعويض.</li>
              </ul>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-[#e7e9ec] p-4 dark:border-[#343434]">
                <h3 className="flex items-center gap-1.5 text-sm font-black text-[#242628] dark:text-white">
                  <BadgeCheck className="h-4 w-4 text-[#078b43]" />
                  شارة التوثيق (موثق ✓)
                </h3>
                <p className="mt-1.5 text-xs leading-6 text-[#565c60] dark:text-[#c7c7c7]">
                  تؤكد مراجعة هوية الحساب وقت التقديم فقط ولا تُعد ضماناً مالياً من سوق فون، ويحق سحبها عند أي مخالفة.
                </p>
              </div>
              <div className="rounded-2xl border border-[#e7e9ec] p-4 dark:border-[#343434]">
                <h3 className="flex items-center gap-1.5 text-sm font-black text-[#242628] dark:text-white">
                  <Wrench className="h-4 w-4 text-[#078b43]" />
                  دليل مراكز الصيانة
                </h3>
                <p className="mt-1.5 text-xs leading-6 text-[#565c60] dark:text-[#c7c7c7]">
                  دليل للتواصل المباشر؛ وشارة «معتمد» أو «VIP» لا تجعل سوق فون طرفاً في الصيانة أو ضامناً لجودة الإصلاح أو قطع الغيار.
                </p>
              </div>
              <div className="rounded-2xl border border-[#e7e9ec] p-4 dark:border-[#343434]">
                <h3 className="flex items-center gap-1.5 text-sm font-black text-[#242628] dark:text-white">
                  <Sparkles className="h-4 w-4 text-[#078b43]" />
                  المساعد الذكي والأسعار
                </h3>
                <p className="mt-1.5 text-xs leading-6 text-[#565c60] dark:text-[#c7c7c7]">
                  ردود المساعد الذكي وجدول «أسعار الموبايلات» معلومات استرشادية فقط وليست عرض بيع ملزماً أو تسعيرة رسمية.
                </p>
              </div>
            </div>
          </section>

          {/* 6. المجتمع والمسؤولية والقانون الحاكم */}
          <section className="mt-8 space-y-5">
            <div>
              <h2 className="text-base font-black text-[#242628] dark:text-white sm:text-lg">
                6. إخلاء المسؤولية وإدارة الحسابات والمجتمع
              </h2>
              <ul className="mt-2 list-disc space-y-1.5 pr-5 text-sm leading-7 text-[#565c60] dark:text-[#c7c7c7]">
                <li>لا تتحمل سوق فون أي مسؤولية قانونية أو مادية عن جودة الأجهزة أو دقة الأوصاف أو نزاعات البيع والشراء أو الإرجاع بين المستخدمين.</li>
                <li>يُحظر التحرش أو الإساءة أو التهديد أو البرمجيات الآلية (Bots) أو محاولات الاختراق؛ ويحق للإدارة حذف الإعلانات أو التعليقات، أو منع المستخدم من التعليق، أو حظر الحساب نهائياً والتعاون مع الجهات القضائية المختصة.</li>
                <li>تحتفظ الإدارة بحق تعديل هذه الشروط مع إشعار المستخدمين بالتغييرات الجوهرية، ويُعد استمرار الاستخدام قبولاً للنسخة المحدثة.</li>
              </ul>
            </div>

            <div>
              <h2 className="text-base font-black text-[#242628] dark:text-white sm:text-lg">7. القانون الحاكم</h2>
              <p className="mt-2 text-sm leading-7 text-[#565c60] dark:text-[#c7c7c7]">
                تخضع هذه الشروط والأحكام لقوانين <strong>جمهورية مصر العربية</strong> بالنسبة للمستخدمين في مصر، ولأنظمة وقوانين <strong>المملكة العربية السعودية</strong> بالنسبة للمستخدمين في السعودية، وتختص المحاكم المختصة في كل دولة بالفصل في أي نزاع.
              </p>
            </div>
          </section>

          {/* 8. التواصل */}
          <section className="mt-8 border-t border-[#eceeed] pt-6 dark:border-[#2e2e2e]">
            <h2 className="flex items-center gap-2 text-base font-black text-[#242628] dark:text-white sm:text-lg">
              <Mail className="h-5 w-5 text-[#078b43]" />
              <span>8. التواصل والإبلاغ عن المخالفات</span>
            </h2>
            <p className="mt-2 text-sm leading-7 text-[#565c60] dark:text-[#c7c7c7]">
              لأي استفسارات أو شكاوى أو إبلاغ عن إعلان مشبوه، تواصل معنا عبر البريد الرسمي أو صفحة التواصل:
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-bold">
              <a
                href="mailto:support@souqphone.com"
                className="inline-flex items-center gap-2 rounded-xl bg-[#078b43] px-4 py-2.5 text-white shadow-sm transition hover:bg-[#06783a]"
              >
                <Mail className="h-4 w-4" />
                <span dir="ltr">support@souqphone.com</span>
              </a>
              <Link href="/privacy" className="inline-flex items-center gap-2 rounded-xl border border-[#dfe6e2] bg-white px-4 py-2.5 text-[#4f555a] transition hover:bg-[#f5f7f6] dark:border-[#353535] dark:bg-[#202020] dark:text-[#d0d0d0]">
                <span>سياسة الخصوصية</span>
              </Link>
              <Link href="/delete-account" className="inline-flex items-center gap-2 rounded-xl border border-[#dfe6e2] bg-white px-4 py-2.5 text-[#4f555a] transition hover:bg-[#f5f7f6] dark:border-[#353535] dark:bg-[#202020] dark:text-[#d0d0d0]">
                <span>حذف الحساب</span>
              </Link>
              <Link href="/contact" className="inline-flex items-center gap-2 rounded-xl border border-[#dfe6e2] bg-white px-4 py-2.5 text-[#4f555a] transition hover:bg-[#f5f7f6] dark:border-[#353535] dark:bg-[#202020] dark:text-[#d0d0d0]">
                <span>صفحة اتصل بنا</span>
                <ArrowRight className="h-3.5 w-3.5 rotate-180" />
              </Link>
            </div>
          </section>
        </article>
      </div>
    </main>
  );
}
