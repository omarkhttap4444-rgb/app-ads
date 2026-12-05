import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ALLOWED_USER_PROFILE_UPDATE_COLUMNS,
  buildSafeProfileDetailsUpdate,
  sanitizeUserProfilePatch,
} from '../../src/lib/profile-update';
import {
  markAllOwnNotificationsAsRead,
  type MarkAllNotificationsRpcClient,
} from '../../src/lib/notifications-actions';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';

test('buildSafeProfileDetailsUpdate maps phone input to contact_phone and omits protected PII columns', () => {
  const payload = buildSafeProfileDetailsUpdate({
    name: '  متجر الفرسان  ',
    contactPhone: '  01012345678  ',
    governorate: ' القاهرة ',
    bio: '  أفضل صيانة وهواتف  ',
    nowIso: '2026-12-05T18:00:00.000Z',
  });

  assert.deepEqual(payload, {
    name: 'متجر الفرسان',
    contact_phone: '01012345678',
    is_contact_phone_visible: true,
    governorate: 'القاهرة',
    bio: 'أفضل صيانة وهواتف',
    updated_at: '2026-12-05T18:00:00.000Z',
  });

  assert.equal('phone' in payload, false, 'Must never write users.phone directly');
  assert.equal('email' in payload, false, 'Must never write users.email directly');

  const emptyContact = buildSafeProfileDetailsUpdate({
    name: 'بائع',
    contactPhone: '   ',
    governorate: '',
    bio: '   ',
    nowIso: '2026-12-05T18:00:00.000Z',
  });
  assert.equal(emptyContact.contact_phone, null);
  assert.equal(emptyContact.is_contact_phone_visible, false);
  assert.equal(emptyContact.governorate, null);
  assert.equal(emptyContact.bio, null);
});

test('sanitizeUserProfilePatch preserves all 10 allowed columns and strips all sensitive/PII/metric columns', () => {
  const dirtyPatch: Record<string, unknown> = {
    // Allowed 10 columns
    name: 'أحمد',
    profile_image_url: 'https://cdn.example/a.webp',
    cover_image_url: 'https://cdn.example/c.webp',
    bio: 'نبذة',
    governorate: 'الجيزة',
    contact_phone: '01000000000',
    is_contact_phone_visible: true,
    contact_whatsapp: '01000000001',
    is_contact_whatsapp_visible: true,
    updated_at: '2026-12-05T18:00:00.000Z',
    // Disallowed / sensitive columns
    id: USER_B,
    user_id: USER_B,
    auth_user_id: USER_B,
    email: 'spoof@example.com',
    phone: '01999999999',
    is_store: true,
    is_verified: true,
    seller_rating: 5.0,
    seller_ratings_count: 999,
    followers_count: 9999,
    following_count: 8888,
    subscription_type: 'pro',
    subscription_end_date: '2099-01-01T00:00:00Z',
    glow_mode: 'animated',
  };

  const sanitized = sanitizeUserProfilePatch(dirtyPatch);
  assert.deepEqual(
    Object.keys(sanitized).sort(),
    [...ALLOWED_USER_PROFILE_UPDATE_COLUMNS].sort(),
  );
  assert.equal('phone' in sanitized, false);
  assert.equal('email' in sanitized, false);
  assert.equal('is_store' in sanitized, false);
  assert.equal('is_verified' in sanitized, false);
  assert.equal('seller_rating' in sanitized, false);
  assert.equal('followers_count' in sanitized, false);
  assert.equal('following_count' in sanitized, false);
  assert.equal('subscription_type' in sanitized, false);
  assert.equal('subscription_end_date' in sanitized, false);
  assert.equal('auth_user_id' in sanitized, false);
});

test('ProfileHeader.tsx routes details save through buildSafeProfileDetailsUpdate without direct users.phone write', () => {
  const src = readFileSync(
    join(process.cwd(), 'src', 'components', 'ProfileHeader.tsx'),
    'utf8',
  );
  assert.ok(
    src.includes('buildSafeProfileDetailsUpdate'),
    'ProfileHeader must use buildSafeProfileDetailsUpdate',
  );
  const saveBlock = src.slice(
    src.indexOf('const handleSaveDetails'),
    src.indexOf('const profileImage ='),
  );
  assert.equal(
    /\bphone\s*:/.test(saveBlock),
    false,
    'handleSaveDetails must not write raw `phone` column to public.users',
  );
});

test('markAllOwnNotificationsAsRead marks ONLY authenticated owner notifications as read (positive + negative)', async () => {
  const notifications = [
    { id: 'n1', user_id: USER_A, is_read: false, type: 'like' },
    { id: 'n2', user_id: USER_A, is_read: false, type: 'comment' },
    { id: 'n3', user_id: USER_B, is_read: false, type: 'like' },
  ];
  const rpcCalls: Array<{ fn: string; params?: Record<string, unknown> }> = [];

  const mockClient: MarkAllNotificationsRpcClient = {
    async rpc(fn, params) {
      rpcCalls.push({ fn, params });
      if (fn !== 'mark_all_notifications_as_read') {
        return { error: { message: 'unknown rpc' } };
      }
      const pUserId = params?.p_user_id;
      if (pUserId !== USER_A) {
        return { error: { message: 'forbidden', code: 'P0001' } };
      }
      for (const row of notifications) {
        if (row.user_id === pUserId && !row.is_read) {
          row.is_read = true;
        }
      }
      return { error: null };
    },
  };

  // Positive: Owner User A marks own notifications as read
  const positiveRes = await markAllOwnNotificationsAsRead(mockClient, USER_A);
  assert.deepEqual(positiveRes, { ok: true });
  assert.equal(rpcCalls.length, 1);
  assert.deepEqual(rpcCalls[0], {
    fn: 'mark_all_notifications_as_read',
    params: { p_user_id: USER_A },
  });
  assert.equal(notifications.filter((n) => n.user_id === USER_A).every((n) => n.is_read), true);
  assert.equal(
    notifications.find((n) => n.user_id === USER_B)?.is_read,
    false,
    'User B unread notifications must remain completely untouched',
  );

  // Negative: User A attempting to target User B is blocked before RPC call
  const crossUserRes = await markAllOwnNotificationsAsRead(mockClient, USER_A, USER_B);
  assert.deepEqual(crossUserRes, {
    ok: false,
    reason: 'forbidden_target',
    error: 'forbidden',
  });
  assert.equal(rpcCalls.length, 1, 'Cross-user target must be rejected without calling RPC');

  // Negative: Unauthenticated caller is rejected
  const anonRes = await markAllOwnNotificationsAsRead(mockClient, null);
  assert.deepEqual(anonRes, { ok: false, reason: 'unauthenticated' });
  assert.equal(rpcCalls.length, 1);
});
