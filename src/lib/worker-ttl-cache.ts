import { supabase } from './supabase';
import { isSaudiMarketLocation } from './market-config';
import { EGYPT_GOVERNORATES, isKnownSeoBrand } from './seo-content';

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

const valueCache = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();

export async function getOrLoadTtlCache<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  nowMs: () => number = Date.now,
): Promise<T> {
  const now = nowMs();
  const existing = valueCache.get(key) as CacheEntry<T> | undefined;
  if (existing && existing.expiresAt > now) {
    return existing.value;
  }

  const pending = inFlight.get(key) as Promise<T> | undefined;
  if (pending) {
    return pending;
  }

  const promise = loader()
    .then((result) => {
      valueCache.set(key, { value: result, expiresAt: nowMs() + ttlMs });
      return result;
    })
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, promise);
  return promise;
}

export function clearWorkerTtlCache(): void {
  valueCache.clear();
  inFlight.clear();
}

export type CachedCategory = {
  id: string;
  name: string;
  icon_url: string | null;
  display_order: number | null;
};

export async function getCachedActiveCategories(): Promise<CachedCategory[]> {
  return getOrLoadTtlCache('categories:active', 4 * 60 * 60_000, async () => {
    const { data, error } = await supabase
      .from('categories')
      .select('id, name, icon_url, display_order')
      .eq('is_active', true)
      .order('display_order', { ascending: true });
    if (error) {
      console.error('[worker-cache] categories load failed:', error.message);
      return [];
    }
    return (data ?? []) as CachedCategory[];
  });
}

export type CachedMarketPriceRow = {
  model_name: string | null;
  market_price: number | null;
};

export async function getCachedPhoneMarketPrices(): Promise<CachedMarketPriceRow[]> {
  return getOrLoadTtlCache('phone_market_prices:all', 12 * 60 * 60_000, async () => {
    const { data, error } = await supabase
      .from('phone_market_prices')
      .select('model_name, market_price')
      .limit(500);
    if (error) {
      console.error('[worker-cache] phone_market_prices load failed:', error.message);
      return [];
    }
    return (data ?? []) as CachedMarketPriceRow[];
  });
}

export async function findCachedOfficialMarketPrices(
  rawModelToken: string,
  limit = 5,
): Promise<CachedMarketPriceRow[]> {
  const token = rawModelToken.trim().toLowerCase();
  if (token.length < 2) return [];
  const all = await getCachedPhoneMarketPrices();
  const matches: CachedMarketPriceRow[] = [];
  for (const row of all) {
    const name = String(row.model_name ?? '').toLowerCase();
    if (name.includes(token)) {
      matches.push(row);
      if (matches.length >= limit) break;
    }
  }
  return matches;
}

export async function getCachedFeedCinematicAds<T = Record<string, unknown>>(
  country: string,
  limit: number,
): Promise<T[]> {
  const all = await getOrLoadTtlCache<T[]>(
    `cinematic_ads:${country}`,
    60 * 60_000,
    async () => {
      const { data, error } = await supabase
        .from('v_public_feed_cinematic_ads')
        .select(
          'id, title, subtitle, image_url, action_type, action_data, advertiser_name, frequency_interval, sort_order, country_code',
        )
        .or(`country_code.eq.${country},country_code.eq.ALL`)
        .order('sort_order', { ascending: true })
        .limit(10);
      if (error) {
        console.error('[worker-cache] cinematic ads load failed:', error.message);
        return [];
      }
      return (data ?? []) as T[];
    },
  );
  return all.slice(0, limit);
}

export async function getCachedActivePinnedAds<T = Record<string, unknown>>(
  limit = 10,
): Promise<T[]> {
  const all = await getOrLoadTtlCache<T[]>('pinned_ads:active', 60 * 60_000, async () => {
    const { data, error } = await supabase.rpc('get_active_pinned_ads', { p_limit: 12 });
    if (error) {
      console.error('[worker-cache] pinned ads load failed:', error.message);
      return [];
    }
    return (data ?? []) as T[];
  });
  return all.slice(0, limit);
}

export async function getCachedHomeBanners(
  country: string,
): Promise<Array<Record<string, unknown>>> {
  return getOrLoadTtlCache(`home_banners:${country}`, 60 * 60_000, async () => {
    const { data, error } = await supabase
      .from('app_banners')
      .select('id, title, subtitle, image_url, link_url')
      .eq('placement', 'home_top')
      .eq('country_code', country)
      .not('image_url', 'is', null)
      .neq('image_url', '')
      .order('sort_order', { ascending: true })
      .limit(10);
    if (error) {
      console.error('[worker-cache] home banners load failed:', error.message);
      return [];
    }
    return (data ?? []) as Array<Record<string, unknown>>;
  });
}

export async function getCachedHomeCustomSectionsValue(): Promise<unknown> {
  return getOrLoadTtlCache('app_settings:home_custom_sections', 60 * 60_000, async () => {
    const { data, error } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'home_custom_sections')
      .maybeSingle();
    if (error) return null;
    return data?.value ?? null;
  });
}

type BrandLocationRow = {
  location: string | null;
  brand: string | null;
};

/**
 * Replaces 176,000+ per-request `count=exact` queries on `products` for
 * Brand+Location SEO pages by aggregating active Egypt product brand/location
 * counts once every 30 minutes per Worker isolate.
 */
export async function getCachedBrandLocationCount(
  brand: string,
  location: string,
): Promise<number> {
  if (!brand || !location) return 0;
  const counts = await getOrLoadTtlCache<Map<string, number>>(
    'seo:brand_location_counts:EG',
    3 * 60 * 60_000,
    async () => {
      const map = new Map<string, number>();
      const pageSize = 1000;
      for (let from = 0; from < 10000; from += pageSize) {
        const { data, error } = await supabase
          .from('products')
          .select('location, brand:specifications->>brand')
          .eq('is_sold', false)
          .range(from, from + pageSize - 1);
        if (error) {
          console.error('[worker-cache] brand/location counts load failed:', error.message);
          break;
        }
        const rows = (data ?? []) as unknown as BrandLocationRow[];
        if (rows.length === 0) break;
        for (const row of rows) {
          if (isSaudiMarketLocation(row.location)) continue;
          const b = (row.brand ?? '').trim();
          if (!b || !isKnownSeoBrand(b)) continue;
          const gov = EGYPT_GOVERNORATES.find((g) => row.location?.startsWith(g));
          if (!gov) continue;
          const key = `${b.toLowerCase()}||${gov}`;
          map.set(key, (map.get(key) ?? 0) + 1);
        }
        if (rows.length < pageSize) break;
      }
      return map;
    },
  );
  return counts.get(`${brand.trim().toLowerCase()}||${location.trim()}`) ?? 0;
}
