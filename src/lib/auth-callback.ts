export type AuthCallbackRpcClient = {
  rpc: (
    fn: string,
    params?: Record<string, unknown>,
  ) => PromiseLike<{ error: { message?: string; code?: string } | null }>;
  auth: {
    signOut: () => PromiseLike<unknown>;
  };
};

export type FinalizeAuthCallbackResult =
  | { ok: true; redirectTo: string }
  | {
      ok: false;
      reason: 'account_banned' | 'missing_rpc' | 'rpc_error';
      message: string;
    };

/**
 * Ensures the signed-in user's `public.users` row via the server-side `ensure_user_row` RPC.
 * - Never performs direct client `upsert` / `insert` on `public.users` (and never writes `email`).
 * - Never treats row-initialization failure as a successful sign-in.
 */
export async function finalizeAuthCallbackSignIn(
  client: AuthCallbackRpcClient,
  targetPath: string,
): Promise<FinalizeAuthCallbackResult> {
  try {
    const { error } = await client.rpc('ensure_user_row');
    if (!error) {
      return { ok: true, redirectTo: targetPath };
    }

    const code = (error.code ?? '').toLowerCase();
    const msg = (error.message ?? '').toLowerCase();

    if (msg.includes('account_banned') || msg.includes('banned')) {
      try {
        await client.auth.signOut();
      } catch {
        // Best-effort sign-out on banned session
      }
      return {
        ok: false,
        reason: 'account_banned',
        message: 'تم تعليق هذا الحساب. يرجى التواصل مع الدعم الفني.',
      };
    }

    if (
      code === 'pgrst202' ||
      code === '42883' ||
      msg.includes('could not find the function')
    ) {
      return {
        ok: false,
        reason: 'missing_rpc',
        message: 'تعذر تهيئة ملف الحساب حالياً. يرجى المحاولة مرة أخرى لاحقاً.',
      };
    }

    return {
      ok: false,
      reason: 'rpc_error',
      message: 'تعذر تجهيز بيانات حسابك لإتمام تسجيل الدخول. يرجى المحاولة مرة أخرى.',
    };
  } catch {
    return {
      ok: false,
      reason: 'rpc_error',
      message: 'تعذر الاتصال بالخادم لإتمام تهيئة الحساب. يرجى المحاولة مرة أخرى.',
    };
  }
}
