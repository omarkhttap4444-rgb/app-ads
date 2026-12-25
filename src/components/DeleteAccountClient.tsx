'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  LogIn,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';

const ERROR_MESSAGES: Record<string, string> = {
  protected_admin_account:
    'لا يمكن حذف حساب إداري محمي من هذه الصفحة. يرجى مراجعة إدارة النظام.',
  unauthorized: 'يرجى تسجيل الدخول أولاً لإتمام حذف الحساب.',
  invalid_token: 'انتهت جلسة تسجيل الدخول. يرجى إعادة تسجيل الدخول والمحاولة مجدداً.',
  forbidden_target_user: 'عملية غير مصرح بها.',
  account_delete_failed:
    'تعذر إتمام حذف الحساب حالياً. لم يتم حذف حسابك، يرجى المحاولة لاحقاً.',
};

export default function DeleteAccountClient() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!mounted) return;
        setUserEmail(data.user?.email ?? (data.user ? 'حساب مسجّل' : null));
      })
      .catch(() => {
        if (mounted) setUserEmail(null);
      })
      .finally(() => {
        if (mounted) setCheckingAuth(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  async function handleDeleteAccount() {
    if (!confirmed || submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) {
        setError(ERROR_MESSAGES.unauthorized);
        setSubmitting(false);
        return;
      }

      const { data, error: invokeError } = await supabase.functions.invoke(
        'delete-own-account',
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          body: {},
        },
      );

      if (invokeError) {
        const errCode =
          typeof data === 'object' && data !== null && 'error' in data
            ? String((data as { error?: unknown }).error ?? '')
            : '';
        setError(
          ERROR_MESSAGES[errCode] ?? ERROR_MESSAGES.account_delete_failed,
        );
        setSubmitting(false);
        return;
      }

      const ok =
        typeof data === 'object' &&
        data !== null &&
        (data as { ok?: unknown }).ok === true &&
        (data as { deleted?: unknown }).deleted === true;

      if (!ok) {
        const errCode =
          typeof data === 'object' && data !== null && 'error' in data
            ? String((data as { error?: unknown }).error ?? '')
            : '';
        setError(
          ERROR_MESSAGES[errCode] ?? ERROR_MESSAGES.account_delete_failed,
        );
        setSubmitting(false);
        return;
      }

      await supabase.auth.signOut().catch(() => undefined);
      setDeleted(true);
      setUserEmail(null);
    } catch {
      setError('تعذر الاتصال بالخادم حالياً. لم يتم حذف حسابك، حاول مرة أخرى.');
    } finally {
      setSubmitting(false);
    }
  }

  if (deleted) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-right">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
          <div>
            <h3 className="text-lg font-extrabold text-emerald-950">
              تم حذف حسابك نهائياً
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-emerald-900/80">
              تمت إزالة حسابك وبياناتك الشخصية وإعلاناتك من خوادم سوق فون بنجاح.
              إذا كان لديك اشتراك مدفوع عبر Google Play، تذكّر إلغاءه من إعدادات
              اشتراكات متجر Google Play.
            </p>
            <Link
              href="/"
              className="mt-4 inline-flex items-center rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700"
            >
              العودة للصفحة الرئيسية
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (checkingAuth) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
        <span>جاري التحقق من حالة تسجيل الدخول...</span>
      </div>
    );
  }

  if (!userEmail) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700">
            <LogIn className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h3 className="text-base font-extrabold text-slate-900">
              حذف الحساب مباشرة عبر الويب
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              لتنفيذ الحذف الفوري من المتصفح، سجّل الدخول أولاً إلى حسابك في سوق
              فون ثم عُد إلى هذه الصفحة لتأكيد الحذف.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href="/login?next=/delete-account"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700"
              >
                <LogIn className="h-4 w-4" />
                <span>تسجيل الدخول لحذف الحساب</span>
              </Link>
              <a
                href="mailto:support@souqphone.com?subject=%D8%B7%D9%84%D8%A8%20%D8%AD%D8%B0%D9%81%20%D8%AD%D8%B3%D8%A7%D8%A8%20%D8%B3%D9%88%D9%82%20%D9%81%D9%88%D9%86"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-100"
              >
                التواصل مع الدعم الفني
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-red-200 bg-white p-6 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-red-50 p-2.5 text-red-600">
          <ShieldAlert className="h-5 w-5" />
        </div>
        <div className="flex-1">
          <h3 className="text-base font-extrabold text-slate-900">
            تأكيد الحذف النهائي للحساب
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            أنت مسجّل الدخول حالياً بالحساب:{' '}
            <span className="font-bold text-slate-900" dir="ltr">
              {userEmail}
            </span>
          </p>

          <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-red-100 bg-red-50/60 p-3.5 text-sm text-slate-800">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              disabled={submitting}
              className="mt-1 h-4 w-4 accent-red-600"
            />
            <span>
              أفهم أن حذف الحساب إجراء فوري ونهائي لا يمكن التراجع عنه، وسيؤدي
              إلى حذف ملفي الشخصي وإعلاناتي ومحادثاتي وصوري الشخصية من سوق فون.
            </span>
          </label>

          {error && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            disabled={!confirmed || submitting}
            onClick={handleDeleteAccount}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
            <span>
              {submitting ? 'جاري حذف الحساب...' : 'حذف حسابي نهائياً'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
