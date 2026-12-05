export type MarkAllNotificationsRpcClient = {
  rpc: (
    fn: string,
    params?: Record<string, unknown>,
  ) => PromiseLike<{ error: { message?: string; code?: string } | null }>;
};

export type MarkAllNotificationsResult =
  | { ok: true }
  | { ok: false; reason: 'unauthenticated' | 'forbidden_target' | 'rpc_error'; error?: string };

/**
 * Calls `mark_all_notifications_as_read` strictly for the authenticated owner.
 * Rejects unauthenticated calls and cross-user target mismatches client-side
 * (mirroring the database `SECURITY DEFINER` ownership guard).
 */
export async function markAllOwnNotificationsAsRead(
  client: MarkAllNotificationsRpcClient,
  actorUserId: string | null | undefined,
  targetUserId?: string | null,
): Promise<MarkAllNotificationsResult> {
  const cleanActor = actorUserId?.trim() ?? '';
  if (!cleanActor) {
    return { ok: false, reason: 'unauthenticated' };
  }

  const cleanTarget = targetUserId?.trim() || cleanActor;
  if (cleanTarget !== cleanActor) {
    return {
      ok: false,
      reason: 'forbidden_target',
      error: 'forbidden',
    };
  }

  const { error } = await client.rpc('mark_all_notifications_as_read', {
    p_user_id: cleanActor,
  });

  if (error) {
    return {
      ok: false,
      reason: 'rpc_error',
      error: error.message || error.code || 'rpc_error',
    };
  }

  return { ok: true };
}
