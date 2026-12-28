import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  BadgeCheck,
  Bell,
  Camera,
  CheckCircle2,
  ChevronLeft,
  Database,
  ExternalLink,
  FileText,
  Key,
  Lock,
  Mail,
  MapPin,
  Mic,
  Radio,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  Trash2,
  Users,
} from 'lucide-react';
import JsonLd from '@/components/JsonLd';
import { absoluteUrl, INDEXABLE_ROBOTS } from '@/lib/seo';

export const revalidate = 3600;
const canonicalPath = '/privacy';
const canonicalUrl = absoluteUrl(canonicalPath);

export const metadata: Metadata = {
  title: {
    absolute: 'سياسة الخصوصية | سوق فون',
    default: 'سياسة الخصوصية | سوق فون',
  },
  description:
    'سياسة الخصوصية الرسمية لتطبيق سوق فون (com.souqphone.app) وموقع souqphone.com: بيانات الحساب وGoogle OAuth، توثيق الهوية، الكاميرا والميكروفون، المتاجر، مراكز الصيانة، المساعد الذكي، وحذف الحساب نهائياً.',
  alternates: { canonical: canonicalPath },
  robots: INDEXABLE_ROBOTS,
  openGraph: {
    title: 'سياسة الخصوصية | سوق فون',
    description:
      'سياسة الخصوصية وحماية البيانات لتطبيق وموقع سوق فون: بيع وشراء الموبايلات والإلكترونيات.',
    url: canonicalUrl,
    siteName: 'سوق فون',
    locale: 'ar_EG',
    type: 'article',
    images: [{ url: '/og.png', width: 1731, height: 909, alt: 'سياسة الخصوصية - سوق فون' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'سياسة الخصوصية | سوق فون',
    description:
      'سياسة الخصوصية وحماية البيانات لتطبيق وموقع سوق فون: بيع وشراء الموبايلات والإلكترونيات.',
    images: ['/og.png'],
  },
};

const THIRD_PARTY_PROVIDERS = [
  {
    name: 'Supabase',
    desc: 'المصادقة الآمنة (Auth)، قاعدة البيانات (PostgreSQL)، التخزين الخاص المحمي بسياسات الوصول (RLS)، والوظائف الخلفية (Edge Functions).',
  },
  {
    name: 'Cloudflare (R2 & Workers)',
    desc: 'استضافة وتقديم الموقع الإلكتروني وصور المنتجات والبانرات بسرعة وأمان عبر النطاق images.souqphone.com.',
  },
  {
    name: 'Firebase (Analytics, Crashlytics & FCM)',
    desc: 'قياس الأداء وتحسين التجربة، ورصد أعطال الإنتاج التقنية (Crashlytics)، وإرسال الإشعارات الفورية (FCM).',
  },
  {
    name: 'Paymob',
    desc: 'معالجة المدفوعات الإلكترونية بأمان؛ تُعالج بيانات البطاقات مباشرة لدى Paymob ولا نخزنها لدينا مطلقاً.',
  },
  {
    name: 'Start.io (StartApp)',
    desc: 'في التطبيق فقط: بعد موافقتك الصريحة وتأكيد بلوغ 18 عاماً، لعرض إعلانات مخصصة. عند الرفض أو سحب الموافقة من (الإعدادات ← خصوصية الإعلانات) تُعرض إعلانات عامة غير مخصصة فقط دون تتبع شخصي.',
    link: { href: 'https://www.start.io/policy/privacy-policy/', label: 'سياسة خصوصية Start.io' },
  },
  {
    name: 'Google AdSense',
    desc: 'على الموقع الإلكتروني: لعرض الإعلانات التلقائية وقياس فعاليتها وفق معايير الخصوصية وملفات تعريف الارتباط لشركة Google.',
  },
  {
    name: 'Meta / Facebook App Events',
    desc: 'لقياس أداء التطبيق والأحداث التحليلية وفق إعدادات الخصوصية والنظام.',
  },
  {
    name: 'خرائط OpenStreetMap',
    desc: 'لعرض الخرائط التفاعلية وتحديد مواقع المنتجات ومراكز الصيانة بعد منح إذن الموقع.',
  },
] as const;

export default function PrivacyPolicyPage() {
  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: absoluteUrl('/') },
      { '@type': 'ListItem', position: 2, name: 'سياسة الخصوصية', item: canonicalUrl },
    ],
  };

  const webpage = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'سياسة الخصوصية | سوق فون',
    url: canonicalUrl,
    inLanguage: 'ar-EG',
    description: metadata.description as string,
    publisher: {
      '@type': 'Organization',
      name: 'سوق فون',
      url: absoluteUrl('/'),
      logo: { '@type': 'ImageObject', url: absoluteUrl('/logo.png') },
    },
    mainEntityOfPage: canonicalUrl,
  };

  return (
    <main className="min-h-screen bg-[#f7f8f8] py-8 dark:bg-[#0d0d0d]">
      <JsonLd data={breadcrumb} />
      <JsonLd data={webpage} />

      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <nav className="mb-6 flex items-center gap-2 text-xs font-bold text-[#7c858a]" aria-label="مسار الصفحة">
          <Link href="/" className="transition-colors hover:text-[#078b43]">الرئيسية</Link>
          <ChevronLeft className="h-3.5 w-3.5" />
          <span aria-current="page" className="text-[#242628] dark:text-white">سياسة الخصوصية</span>
        </nav>

        <article className="rounded-[24px] border border-[#e7e9ec] bg-white p-6 shadow-sm dark:border-[#343434] dark:bg-[#1a1a1a] sm:p-10">
          <div className="border-b border-[#eceeed] pb-6 dark:border-[#2e2e2e]">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#ecfdf3] px-3.5 py-1.5 text-xs font-black text-[#078b43] dark:bg-[#132c1e] dark:text-[#52d688]">
              <ShieldCheck className="h-4 w-4" />
              <span>وثيقة رسمية لحماية البيانات والخصوصية</span>
            </div>
            <h1 className="mt-4 text-2xl font-black text-[#242628] dark:text-white sm:text-3xl">
              سياسة الخصوصية – سوق فون
            </h1>
            <p className="mt-2 text-xs leading-6 text-[#7c858a] dark:text-[#9ea3a7]">
              آخر تحديث: <strong className="text-[#242628] dark:text-white">ديسمبر 2026</strong> · تنطبق على تطبيق الهواتف الذكية{' '}
              <strong className="text-[#242628] dark:text-white">&quot;سوق فون: بيع وشراء الموبايلات&quot;</strong> (
              <code className="rounded bg-[#f0f2f4] px-1.5 py-0.5 font-mono text-[11px] dark:bg-[#282828]">com.souqphone.app</code>
              ) والموقع الإلكتروني <strong className="text-[#242628] dark:text-white">souqphone.com</strong> في مصر والسعودية.
            </p>
          </div>

          {/* 1. مقدمة وGoogle OAuth */}
          <section className="mt-8">
            <h2 className="text-lg font-black text-[#242628] dark:text-white sm:text-xl">1. مقدمة ونطاق الامتثال</h2>
            <p className="mt-3 text-sm leading-7 text-[#565c60] dark:text-[#c7c7c7]">
              نلتزم في &quot;سوق فون&quot; بحماية خصوصيتك وبياناتك الشخصية بشفافية كاملة عند استخدام خدمات بيع وشراء الهواتف والإلكترونيات، والمتاجر، ودليل مراكز الصيانة، ومجتمع سوق فون، والمساعد الذكي. نلتزم التزاماً صارماً بمتطلبات{' '}
              <strong className="text-[#242628] dark:text-white">Google API Services User Data Policy</strong> وشروط التحقق من OAuth، وبقانون حماية البيانات الشخصية المصري (رقم 151 لسنة 2020) ونظام حماية البيانات الشخصية السعودي (PDPL).
            </p>
          </section>

          {/* 2. Google Sign-In & OAuth */}
          <section className="mt-8 rounded-2xl border border-[#e7e9ec] bg-[#fafbfb] p-5 dark:border-[#343434] dark:bg-[#202020] sm:p-6">
            <h2 className="flex items-center gap-2 text-base font-black text-[#242628] dark:text-white sm:text-lg">
              <Key className="h-5 w-5 text-[#078b43]" />
              2. تسجيل الدخول عبر Google وأذونات OAuth
            </h2>
            <p className="mt-2 text-sm leading-7 text-[#565c60] dark:text-[#c7c7c7]">
              عند اختيارك تسجيل الدخول بحساب Google، نطلب حصراً الأذونات القياسية الأساسية التالية لإنشاء حسابك وإدارة الجلسة بأمان:
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {[
                { scope: 'openid', label: 'رمز الهوية والتحقق الآمن (ID Token)' },
                { scope: 'email', label: 'البريد الإلكتروني لتعريف الحساب والتواصل' },
                { scope: 'profile', label: 'الاسم الكامل وصورة الملف الشخصي' },
              ].map((item) => (
                <div key={item.scope} className="rounded-xl border border-[#e7e9ec] bg-white p-3 text-center dark:border-[#343434] dark:bg-[#1a1a1a]">
                  <code className="text-xs font-black text-[#078b43] dark:text-[#52d688]">{item.scope}</code>
                  <p className="mt-1 text-[11px] text-[#7c858a]">{item.label}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-xl bg-[#f0faf4] p-3.5 text-xs leading-6 text-[#1c683b] dark:bg-[#132c1e] dark:text-[#8ce6b0]">
              <strong>تأكيد صارم:</strong> لا نصل أبداً إلى Gmail أو Google Drive أو جهات الاتصال، ولا نبيع أو نؤجر بيانات مستخدمي Google ولا نستخدمها في الإعلانات المستهدفة أو مشاركتها مع سماسرة البيانات.
            </div>
          </section>

          {/* 3. البيانات التي نجمعها */}
          <section className="mt-8">
            <h2 className="flex items-center gap-2 text-base font-black text-[#242628] dark:text-white sm:text-lg">
              <Smartphone className="h-5 w-5 text-[#078b43]" />
              3. البيانات التي نجمعها داخل التطبيق والموقع
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {[
                {
                  icon: FileText,
                  title: 'الحساب والإعلانات',
                  text: 'الاسم، البريد، رقم الهاتف، الصورة الشخصية والغلاف، المحافظة، وتفاصيل وصور وملاحظات صوتية المنتجات التي تختار نشرها للعامة.',
                },
                {
                  icon: Lock,
                  title: 'المحادثات والمرفقات الخاصة',
                  text: 'الرسائل النصية والصوتية ومرفقات الصور بين الأطراف؛ تُحفظ مرفقات المحادثات في تخزين خاص محمي برموز جلسة (JWT) غير متاح للعامة.',
                },
                {
                  icon: MapPin,
                  title: 'الموقع والخرائط',
                  text: 'المحافظة أو المدينة التي تختارها، والموقع الدقيق فقط عند تفعيل ميزة الخريطة ومنح الإذن الصريح من نظام التشغيل.',
                },
                {
                  icon: Bell,
                  title: 'البيانات التقنية والإشعارات',
                  text: 'نوع الجهاز، نظام التشغيل، عنوان IP، تقارير الأعطال (Crashlytics)، ورمز الإشعارات (FCM Token) لتسليم إشعارات الحساب والرسائل.',
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div key={card.title} className="rounded-xl border border-[#e7e9ec] p-4 dark:border-[#343434]">
                    <h3 className="flex items-center gap-1.5 text-sm font-black text-[#242628] dark:text-white">
                      <Icon className="h-4 w-4 text-[#078b43]" />
                      {card.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-6 text-[#565c60] dark:text-[#c7c7c7]">{card.text}</p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 4. توثيق الهوية KYC */}
          <section className="mt-8 rounded-2xl border border-[#d6e5dd] bg-[#f4faf6] p-5 dark:border-[#224732] dark:bg-[#12281c] sm:p-6">
            <h2 className="flex items-center gap-2 text-base font-black text-[#173b27] dark:text-[#a2e8c2] sm:text-lg">
              <BadgeCheck className="h-5 w-5 text-[#078b43]" />
              4. بيانات توثيق الهوية بالبطاقة الشخصية (KYC)
            </h2>
            <p className="mt-2 text-sm leading-7 text-[#2b523d] dark:text-[#c2eed6]">
              عند تقديم طلب طوعي للحصول على شارة «موثق ✓»، نجمع الاسم الرباعي، والرقم القومي، والعنوان، وصورة الوجه الأمامي والخلفي لبطاقة الهوية وصورة سيلفي مع البطاقة، وذلك حصراً للتحقق من الهوية ومكافحة الاحتيال.
            </p>
            <ul className="mt-3 list-disc space-y-1.5 pr-5 text-xs leading-6 text-[#2b523d] dark:text-[#c2eed6]">
              <li>تُحفظ صور البطاقة والسيلفي في تخزين سحابي خاص ومشفّر ولا تظهر لأي مستخدم آخر نهائياً.</li>
              <li>يقتصر الاطلاع على فريق المراجعة الإداري المخوّل عبر روابط موقّعة مؤقتة قصيرة العمر.</li>
              <li>لا تُستخدم بيانات الهوية لأي غرض إعلاني أو تجاري، وتُحذف عند حذف الحساب نهائياً أو انتهاء الحاجة الأمنية والقانونية.</li>
            </ul>
          </section>

          {/* 5. الكاميرا والميكروفون والوسائط */}
          <section className="mt-8">
            <h2 className="flex items-center gap-2 text-base font-black text-[#242628] dark:text-white sm:text-lg">
              <Camera className="h-5 w-5 text-[#078b43]" />
              <Mic className="h-5 w-5 text-[#078b43]" />
              5. أذونات الكاميرا والميكروفون وحذف الوسائط
            </h2>
            <ul className="mt-3 list-disc space-y-2 pr-5 text-sm leading-7 text-[#565c60] dark:text-[#c7c7c7]">
              <li><strong>الكاميرا ومعرض الصور:</strong> تُستخدم فقط عندما تختار التقاط أو رفع صور للإعلانات، أو الملف الشخصي، أو المجتمع، أو المحادثات، أو مركز الصيانة، أو طلب توثيق الهوية.</li>
              <li><strong>الميكروفون:</strong> يُستخدم فقط عند اختيارك تسجيل ملاحظة صوتية اختيارية لوصف منتج أو إرسال رسالة صوتية في المحادثة.</li>
              <li>لا يتم تشغيل الكاميرا أو الميكروفون في الخلفية مطلقاً دون إذنك الصريح من نظام التشغيل.</li>
              <li>عند حذف منتج أو صورة أو ملاحظة صوتية أو حذف حسابك، يتم اقتلاع الملفات المرتبطة نهائياً من خوادم الصور والتخزين.</li>
            </ul>
          </section>

          {/* 6. المجتمع ومراكز الصيانة والمساعد الذكي */}
          <section className="mt-8 space-y-4">
            <div className="rounded-2xl border border-[#e7e9ec] bg-[#fafbfb] p-5 dark:border-[#343434] dark:bg-[#202020]">
              <h2 className="flex items-center gap-2 text-base font-black text-[#242628] dark:text-white">
                <Users className="h-5 w-5 text-[#078b43]" />
                6. مجتمع سوق فون (UGC) ودليل مراكز الصيانة
              </h2>
              <p className="mt-2 text-xs leading-6 text-[#565c60] dark:text-[#c7c7c7]">
                المنشورات والصور والتعليقات والتصويتات في «مجتمع سوق فون» وكذلك بيانات مراكز الصيانة المعتمدة (الاسم، الموقع، أرقام التواصل، التخصصات، الصور، التقييمات) مخصصة للعرض العام داخل المنصة. تجنب نشر معلومات سرية علناً، ويمكنك الإبلاغ عن أي محتوى مخالف لمراجعته وإزالته فوراً.
              </p>
            </div>

            <div className="rounded-2xl border border-[#e7e9ec] bg-[#fafbfb] p-5 dark:border-[#343434] dark:bg-[#202020]">
              <h2 className="flex items-center gap-2 text-base font-black text-[#242628] dark:text-white">
                <Sparkles className="h-5 w-5 text-[#078b43]" />
                7. المساعد الذكي (AI Assistant)
              </h2>
              <p className="mt-2 text-xs leading-6 text-[#565c60] dark:text-[#c7c7c7]">
                عند استخدام المساعد الذكي للاستفسار عن الهواتف أو الأسعار، يُرسل نص سؤالك لمزود خدمة الذكاء الاصطناعي لتوليد الإجابة. يُرجى عدم إدخال بيانات شخصية حساسة (مثل الرقم القومي أو كلمات المرور أو بيانات البطاقات البنكية) في استفسارات المساعد الذكي.
              </p>
            </div>

            <div className="rounded-2xl border border-[#e7e9ec] bg-[#fafbfb] p-5 dark:border-[#343434] dark:bg-[#202020]">
              <h2 className="flex items-center gap-2 text-base font-black text-[#242628] dark:text-white">
                <Store className="h-5 w-5 text-[#078b43]" />
                8. خصوصية المتاجر والطلبات
              </h2>
              <p className="mt-2 text-xs leading-6 text-[#565c60] dark:text-[#c7c7c7]">
                تظهر بيانات المتجر العامة للمشترين. عند إتمام طلب عبر السلة، يطلع التاجر على بيانات التوصيل الضرورية فقط (الاسم، الهاتف، العنوان) ويُحظر استخدامها للتسويق أو مشاركتها مع طرف ثالث تحت طائلة إيقاف السلة أو تعليق المتجر. يُحتفظ بسجل الطلبات لمدة لا تقل عن سنة لأغراض الضمان وحل النزاعات.
              </p>
            </div>
          </section>

          {/* 9. خدمات الطرف الثالث */}
          <section className="mt-8 rounded-2xl border border-[#e7e9ec] p-5 dark:border-[#343434] sm:p-6">
            <h2 className="flex items-center gap-2 text-base font-black text-[#242628] dark:text-white sm:text-lg">
              <Radio className="h-5 w-5 text-[#078b43]" />
              9. خدمات الطرف الثالث والبنية السحابية
            </h2>
            <p className="mt-2 text-xs leading-6 text-[#565c60] dark:text-[#c7c7c7]">
              نقل جميع البيانات يتم عبر قنوات مشفّرة (HTTPS/TLS)، ويصل كل مزود فقط للبيانات اللازمة لوظيفته:
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {THIRD_PARTY_PROVIDERS.map((provider) => (
                <div key={provider.name} className="rounded-xl border border-[#eceeed] p-3.5 dark:border-[#2f2f2f]">
                  <strong className="text-xs font-black text-[#242628] dark:text-white">{provider.name}</strong>
                  <p className="mt-1 text-[11px] leading-5 text-[#6b7175] dark:text-[#aeb4b7]">
                    {provider.desc}{' '}
                    {'link' in provider && provider.link ? (
                      <a href={provider.link.href} target="_blank" rel="noopener noreferrer" className="font-bold text-[#078b43] underline dark:text-[#52d688]">
                        {provider.link.label}
                      </a>
                    ) : null}
                  </p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs leading-6 text-[#565c60] dark:text-[#c7c7c7]">
              لمعرفة كيفية معالجة Google للبيانات عبر خدمات شركائها راجع{' '}
              <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-[#078b43] underline dark:text-[#52d688]">
                <span>سياسة Google لخدمات الشركاء</span>
                <ExternalLink className="h-3 w-3" />
              </a>.
            </p>
          </section>

          {/* 10. Google AdSense & Cookies (AR + EN) */}
          <section className="mt-8 rounded-2xl border border-[#e7e9ec] bg-[#fafbfb] p-5 dark:border-[#343434] dark:bg-[#202020] sm:p-6">
            <h2 className="text-base font-black text-[#242628] dark:text-white sm:text-lg">
              10. إعلانات Google AdSense وملفات تعريف الارتباط (Cookies)
            </h2>
            <div className="mt-3 space-y-4 text-xs leading-6 text-[#565c60] dark:text-[#c7c7c7]">
              <p>
                يستخدم موقع سوق فون خدمة Google AdSense لعرض الإعلانات. تستخدم شركة Google وشركاؤها ملفات تعريف الارتباط (Cookies) لعرض الإعلانات استناداً إلى زياراتك السابقة، ويمكنك تعطيل الإعلانات المخصصة عبر{' '}
                <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer" className="font-bold text-[#078b43] underline dark:text-[#52d688]">إعدادات إعلانات Google</a>{' '}
                أو <a href="https://www.aboutads.info" target="_blank" rel="noopener noreferrer" className="font-bold text-[#078b43] underline dark:text-[#52d688]">AboutAds.info</a>.
              </p>
              <div dir="ltr" className="border-t border-[#eceeed] pt-3 text-left dark:border-[#2f2f2f]">
                <strong className="mb-1 block text-[#242628] dark:text-white">Google AdSense and Cookies Notice (English):</strong>
                <p>
                  Souq Phone uses Google AdSense to serve advertisements. Google and its third-party partners use cookies to serve ads based on prior visits to this website or other websites. Users may opt out of personalized advertising at{' '}
                  <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer" className="font-bold text-[#078b43] underline dark:text-[#52d688]">Google Ads Settings</a>{' '}
                  or <a href="https://www.aboutads.info" target="_blank" rel="noopener noreferrer" className="font-bold text-[#078b43] underline dark:text-[#52d688]">AboutAds.info</a>.
                </p>
              </div>
            </div>
          </section>

          {/* 11. الاحتفاظ بالبيانات وحقوق المستخدم وحذف الحساب */}
          <section className="mt-8 rounded-2xl border border-[#e7e9ec] bg-[#fdfefe] p-5 dark:border-[#343434] dark:bg-[#1f1f1f] sm:p-6">
            <h2 className="flex items-center gap-2 text-base font-black text-[#242628] dark:text-white sm:text-lg">
              <Trash2 className="h-5 w-5 text-[#078b43]" />
              11. حقوقك، مدد الاحتفاظ، وحذف الحساب نهائياً
            </h2>
            <ul className="mt-3 space-y-2 text-sm leading-7 text-[#565c60] dark:text-[#c7c7c7]">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-1.5 h-4 w-4 shrink-0 text-[#078b43]" />
                <span><strong>حقوقك:</strong> الوصول لبياناتك، تصحيحها، الاعتراض على معالجتها، سحب الموافقة، وحذف الحساب نهائياً (المنصة مخصصة لمن هم بعمر 18 عاماً فأكثر).</span>
              </li>
              <li className="flex items-start gap-2">
                <Database className="mt-1.5 h-4 w-4 shrink-0 text-[#078b43]" />
                <span><strong>ماذا يُحذف فوراً؟</strong> حساب المصادقة، الاسم، البريد، الهاتف، الصور الشخصية والغلاف، الإعلانات وصورها وملاحظاتها الصوتية، المحادثات، المفضلة، رموز الإشعارات، ملف مركز الصيانة، ومستندات التوثيق. بينما قد تُحفظ سجلات طلبات أطراف أخرى أو التدقيق القانوني مجهولة الهوية فقط.</span>
              </li>
            </ul>
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-[#d6e5dd] bg-[#f4faf6] p-4 dark:border-[#224732] dark:bg-[#12281c]">
              <p className="flex-1 text-xs leading-6 text-[#204930] dark:text-[#c2eed6]">
                يمكنك حذف حسابك فوراً من داخل التطبيق (<strong>الإعدادات ← حذف الحساب نهائياً</strong>) أو مباشرة عبر الويب:
              </p>
              <Link
                href="/delete-account"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#078b43] px-4 py-2 text-xs font-black text-white transition hover:bg-[#06783a]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>صفحة حذف الحساب نهائياً</span>
              </Link>
            </div>
          </section>

          {/* 12. التواصل */}
          <section className="mt-8 border-t border-[#eceeed] pt-6 dark:border-[#2e2e2e]">
            <h2 className="flex items-center gap-2 text-base font-black text-[#242628] dark:text-white sm:text-lg">
              <Mail className="h-5 w-5 text-[#078b43]" />
              12. التواصل والامتثال
            </h2>
            <p className="mt-2 text-sm leading-7 text-[#565c60] dark:text-[#c7c7c7]">
              لأي استفسارات حول سياسة الخصوصية أو حقوق بياناتك أو التحقق من Google OAuth، تواصل معنا مباشرة:
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3 text-xs font-bold">
              <a
                href="mailto:support@souqphone.com"
                className="inline-flex items-center gap-2 rounded-xl bg-[#078b43] px-4 py-2.5 text-white transition hover:bg-[#06783a]"
              >
                <Mail className="h-4 w-4" />
                <span dir="ltr">support@souqphone.com</span>
              </a>
              <Link href="/contact" className="inline-flex items-center gap-2 rounded-xl border border-[#dfe6e2] bg-white px-4 py-2.5 text-[#4f555a] transition hover:bg-[#f5f7f6] dark:border-[#353535] dark:bg-[#202020] dark:text-[#d0d0d0]">
                <span>صفحة اتصل بنا</span>
              </Link>
              <Link href="/terms" className="inline-flex items-center gap-2 rounded-xl border border-[#dfe6e2] bg-white px-4 py-2.5 text-[#4f555a] transition hover:bg-[#f5f7f6] dark:border-[#353535] dark:bg-[#202020] dark:text-[#d0d0d0]">
                <span>الشروط والأحكام</span>
              </Link>
              <Link href="/" className="inline-flex items-center gap-2 rounded-xl border border-[#dfe6e2] bg-white px-4 py-2.5 text-[#4f555a] transition hover:bg-[#f5f7f6] dark:border-[#353535] dark:bg-[#202020] dark:text-[#d0d0d0]">
                <span>العودة إلى سوق فون</span>
                <ArrowRight className="h-4 w-4 rotate-180" />
              </Link>
            </div>
          </section>
        </article>
      </div>
    </main>
  );
}
