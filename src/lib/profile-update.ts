export const ALLOWED_USER_PROFILE_UPDATE_COLUMNS = [
  'name',
  'profile_image_url',
  'cover_image_url',
  'bio',
  'governorate',
  'contact_phone',
  'is_contact_phone_visible',
  'contact_whatsapp',
  'is_contact_whatsapp_visible',
  'updated_at',
] as const;

export type AllowedUserProfileUpdateColumn =
  (typeof ALLOWED_USER_PROFILE_UPDATE_COLUMNS)[number];

const ALLOWED_SET: ReadonlySet<string> = new Set(
  ALLOWED_USER_PROFILE_UPDATE_COLUMNS,
);

export type SafeProfileDetailsInput = {
  name: string;
  contactPhone: string;
  governorate: string;
  bio: string;
  nowIso?: string;
};

export type SafeProfileDetailsPayload = {
  name: string;
  contact_phone: string | null;
  is_contact_phone_visible: boolean;
  governorate: string | null;
  bio: string | null;
  updated_at: string;
};

/**
 * Strips any column outside the column-level UPDATE allowlist enforced on `public.users`.
 * Prevents client payloads from ever writing PII/auth/privilege columns
 * (`phone`, `email`, `id`, `user_id`, `is_store`, `is_verified`, `seller_rating`,
 * `followers_count`, `following_count`, `subscription_*`).
 */
export function sanitizeUserProfilePatch(
  patch: Record<string, unknown>,
): Partial<Record<AllowedUserProfileUpdateColumn, unknown>> {
  const safe: Partial<Record<AllowedUserProfileUpdateColumn, unknown>> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (ALLOWED_SET.has(key)) {
      safe[key as AllowedUserProfileUpdateColumn] = value;
    }
  }
  return safe;
}

export function buildSafeProfileDetailsUpdate(
  input: SafeProfileDetailsInput,
): SafeProfileDetailsPayload {
  const cleanContactPhone = input.contactPhone.trim();
  const payload: SafeProfileDetailsPayload = {
    name: input.name.trim(),
    contact_phone: cleanContactPhone || null,
    is_contact_phone_visible: cleanContactPhone.length > 0,
    governorate: input.governorate.trim() || null,
    bio: input.bio.trim() || null,
    updated_at: input.nowIso ?? new Date().toISOString(),
  };
  return sanitizeUserProfilePatch(payload) as SafeProfileDetailsPayload;
}
