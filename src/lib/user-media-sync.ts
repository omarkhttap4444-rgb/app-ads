export type UserMediaSyncRpcClient = {
  rpc: (
    fn: string,
    params?: Record<string, unknown>,
  ) => PromiseLike<{
    data?: unknown;
    error: { message?: string; code?: string } | null;
  }>;
};

export type SyncUserMediaInput = {
  kind: 'profile' | 'cover';
  newUrl: string | null;
  previousUrl?: string | null;
  purgeOldMedia: (oldUrl: string, kind: 'profile' | 'cover') => Promise<void>;
};

export type SyncUserMediaResult = {
  ok: true;
  oldUrl: string | null;
  purgedOldUrl: boolean;
};

/**
 * Synchronizes user profile/cover media strictly via the atomic server RPC
 * `sync_or_clear_user_media`.
 * - Never falls back to direct `users` / `products.seller_avatar` writes on RPC failure.
 * - Never purges the previous R2 object unless the server explicitly confirms `ok === true`.
 */
export async function syncUserMediaViaRpc(
  client: UserMediaSyncRpcClient,
  input: SyncUserMediaInput,
): Promise<SyncUserMediaResult> {
  const cleanNewUrl = input.newUrl?.trim() || null;

  const { data, error } = await client.rpc('sync_or_clear_user_media', {
    p_kind: input.kind,
    p_new_url: cleanNewUrl,
  });

  if (error) {
    throw new Error(
      `تعذر مزامنة الصورة على الخادم (${error.code || error.message || 'rpc_error'}).`,
    );
  }

  const record =
    data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
  if (!record || record.ok !== true) {
    throw new Error('استجابة غير مؤكدة من الخادم أثناء مزامنة الصورة.');
  }

  const dbOld =
    typeof record.old_url === 'string' && record.old_url.trim().length > 0
      ? record.old_url.trim()
      : null;
  const resolvedOld = dbOld ?? (input.previousUrl?.trim() || null);

  let purgedOldUrl = false;
  if (resolvedOld && resolvedOld !== cleanNewUrl) {
    await input.purgeOldMedia(resolvedOld, input.kind);
    purgedOldUrl = true;
  }

  return {
    ok: true,
    oldUrl: resolvedOld,
    purgedOldUrl,
  };
}
