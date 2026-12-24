import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import {
  fetchMaintenanceCenterById,
  fetchMaintenanceDirectory,
  MaintenanceQueryError,
  type MaintenanceFilterBuilder,
  type MaintenanceQueryClient,
  type PublicMaintenanceCenter,
} from '../../src/lib/maintenance-queries';

type QueryLogEntry = {
  table: string;
  select: string;
  filters: Array<{ op: 'eq' | 'in'; column: string; value: unknown }>;
  limit: number | null;
  maybeSingle: boolean;
  rowsReturned: number;
};

type FixtureStore = {
  centers: Array<Record<string, unknown>>;
  areas: Array<Record<string, unknown>>;
  specialties: Array<Record<string, unknown>>;
  links: Array<Record<string, unknown>>;
  forceErrorOnId?: string;
};

function createIsolatedMockClient(store: FixtureStore): {
  client: MaintenanceQueryClient;
  queries: QueryLogEntry[];
} {
  const queries: QueryLogEntry[] = [];

  const getTableRows = (table: string): Array<Record<string, unknown>> => {
    if (table === 'maintenance_centers_public') return store.centers;
    if (table === 'maintenance_areas') return store.areas;
    if (table === 'maintenance_specialties') return store.specialties;
    if (table === 'maintenance_center_specialties') return store.links;
    throw new Error(`Unexpected table queried: ${table}`);
  };

  const client: MaintenanceQueryClient = {
    from(table: string) {
      return {
        select(columns: string): MaintenanceFilterBuilder {
          const filters: Array<{ op: 'eq' | 'in'; column: string; value: unknown }> = [];
          let limitCount: number | null = null;
          let singleMode = false;

          const execute = async (): Promise<{
            data: unknown;
            error: { message?: string; code?: string } | null;
            status?: number;
          }> => {
            const idFilter = filters.find((f) => f.op === 'eq' && f.column === 'id');
            if (
              table === 'maintenance_centers_public' &&
              store.forceErrorOnId &&
              idFilter?.value === store.forceErrorOnId
            ) {
              queries.push({
                table,
                select: columns,
                filters: [...filters],
                limit: limitCount,
                maybeSingle: singleMode,
                rowsReturned: 0,
              });
              return {
                data: null,
                error: { message: 'invalid input syntax for type uuid', code: '22P02' },
                status: 400,
              };
            }

            let rows = [...getTableRows(table)];
            for (const f of filters) {
              if (f.op === 'eq') {
                rows = rows.filter((r) => r[f.column] === f.value);
              } else if (f.op === 'in' && Array.isArray(f.value)) {
                const allowed = new Set(f.value);
                rows = rows.filter((r) => allowed.has(r[f.column]));
              }
            }
            if (limitCount !== null) {
              rows = rows.slice(0, limitCount);
            }

            const data = singleMode ? (rows[0] ?? null) : rows;
            const rowsReturned = singleMode ? (data ? 1 : 0) : rows.length;
            queries.push({
              table,
              select: columns,
              filters: [...filters],
              limit: limitCount,
              maybeSingle: singleMode,
              rowsReturned,
            });
            return { data, error: null };
          };

          const builder: MaintenanceFilterBuilder = {
            eq(column, value) {
              filters.push({ op: 'eq', column, value });
              return builder;
            },
            in(column, values) {
              filters.push({ op: 'in', column, value: values });
              return builder;
            },
            order() {
              return builder;
            },
            limit(count) {
              limitCount = count;
              return builder;
            },
            maybeSingle() {
              singleMode = true;
              return {
                then(onfulfilled, onrejected) {
                  return execute().then(onfulfilled, onrejected);
                },
              };
            },
            then(onfulfilled, onrejected) {
              return execute().then(onfulfilled, onrejected);
            },
          };

          return builder;
        },
      };
    },
  };

  return { client, queries };
}

function buildSeoAndJsonLdProjection(center: PublicMaintenanceCenter) {
  const area = center.area_name_ar || center.governorate;
  const title = `${center.name} — صيانة موبايلات في ${area} | سوق فون`;
  const description = [
    `${center.name} لصيانة الهواتف في ${area}.`,
    center.warranty_text && center.warranty_text !== 'بدون ضمان' ? center.warranty_text : null,
    center.specialty_titles.length > 0
      ? `التخصصات: ${center.specialty_titles.slice(0, 4).join('، ')}.`
      : null,
    center.detailed_address,
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 160);
  const ogImage = center.cover_url || center.gallery_images[0] || '/og.png';
  const canonical = `/maintenance/${encodeURIComponent(center.id)}`;

  return {
    metadata: { title, description, ogImage, canonical },
    jsonLd: {
      name: center.name,
      description: center.center_bio || `مركز صيانة هواتف معتمد في ${area}`,
      images: [center.cover_url, ...center.gallery_images].filter(Boolean),
      telephone: center.primary_phone || undefined,
      address: {
        streetAddress: center.detailed_address,
        addressLocality: area,
        addressRegion: center.governorate,
        addressCountry: 'EG',
      },
      geo:
        center.latitude !== null && center.longitude !== null
          ? { latitude: center.latitude, longitude: center.longitude }
          : null,
      aggregateRating:
        center.average_rating > 0 && center.reviews_count > 0
          ? {
              ratingValue: Number(center.average_rating.toFixed(1)),
              reviewCount: center.reviews_count,
            }
          : null,
    },
  };
}

function createFixtureStore(): FixtureStore {
  const areas = [
    { id: 'area-nasr', name_ar: 'مدينة نصر', governorate: 'القاهرة', is_active: true },
    { id: 'area-inactive', name_ar: 'منطقة غير مفعلة', governorate: 'الجيزة', is_active: false },
  ];
  const specialties = [
    { id: 'spec-screen', title_ar: 'تغيير شاشات أصلية', is_active: true },
    { id: 'spec-ic', title_ar: 'صيانة بوردة وIC', is_active: true },
  ];

  const centers: Array<Record<string, unknown>> = [
    {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'مركز النخبة لصيانة المحمول',
      logo_url: 'https://images.souqphone.com/logo-1.webp',
      cover_url: 'https://images.souqphone.com/cover-1.webp',
      gallery_images: [
        'https://images.souqphone.com/g1.webp',
        'https://images.souqphone.com/g2.webp',
      ],
      area_id: 'area-nasr',
      governorate: 'القاهرة القديمة',
      area_name_ar: 'اسم احتياطي',
      landmark_or_mall: 'مول السراج',
      detailed_address: 'شارع عباس العقاد - برج 14',
      latitude: 30.0561,
      longitude: 31.3301,
      primary_phone: '01012345678',
      whatsapp_number: '01012345678',
      working_hours_text: 'يومياً: 12:00 م - 11:00 م',
      available_spare_parts: 'أصلي وتوكيل',
      warranty_text: 'ضمان 90 يوم',
      center_bio: 'مركز متخصص في صيانة الآيفون والسامسونج أمام العميل.',
      service_perks: ['free_diagnosis', 'instant_repair'],
      supported_models_json: JSON.stringify({
        all_brands: false,
        brands: { Apple: true, Samsung: true, Xiaomi: true },
      }),
      is_verified: true,
      is_featured_active: true,
      average_rating: 4.85,
      reviews_count: 42,
      updated_at: '2026-12-01T10:00:00Z',
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      name: 'مركز الجيزة بدون منطقة نشطة',
      logo_url: null,
      cover_url: null,
      gallery_images: [],
      area_id: 'area-inactive',
      governorate: 'الجيزة',
      area_name_ar: 'فيصل',
      landmark_or_mall: null,
      detailed_address: 'شارع الملك فيصل',
      latitude: null,
      longitude: null,
      primary_phone: '01122334455',
      whatsapp_number: null,
      working_hours_text: 'يومياً: 11:00 ص - 10:00 م',
      available_spare_parts: null,
      warranty_text: null,
      center_bio: null,
      service_perks: [],
      supported_models_json: { all_brands: true, brands: {} },
      is_verified: false,
      is_featured_active: false,
      average_rating: 0,
      reviews_count: 0,
      updated_at: null,
    },
    {
      id: '33333333-3333-4333-8333-333333333333',
      name: 'مركز بدون area_id',
      logo_url: null,
      cover_url: null,
      gallery_images: [],
      area_id: '',
      governorate: 'الإسكندرية',
      area_name_ar: 'سموحة',
      landmark_or_mall: null,
      detailed_address: 'سموحة شارع فوزي معاذ',
      latitude: 31.2156,
      longitude: 29.9553,
      primary_phone: '01233445566',
      whatsapp_number: null,
      working_hours_text: '10 ص - 10 م',
      available_spare_parts: null,
      warranty_text: 'ضمان 30 يوم',
      center_bio: null,
      service_perks: ['pickup_delivery'],
      supported_models_json: null,
      is_verified: true,
      is_featured_active: false,
      average_rating: 4.5,
      reviews_count: 8,
      updated_at: '2026-12-02T12:00:00Z',
    },
  ];

  // Add 130 extra centers to simulate a directory exceeding the 120-row cap
  for (let i = 4; i <= 135; i++) {
    centers.push({
      id: `center-${i}`,
      name: `مركز صيانة رقم ${i}`,
      area_id: 'area-nasr',
      detailed_address: `عنوان ${i}`,
      primary_phone: `0100000${String(i).padStart(4, '0')}`,
      is_verified: false,
      is_featured_active: false,
      average_rating: 4.0,
      reviews_count: 1,
    });
  }

  const links: Array<Record<string, unknown>> = [
    {
      center_id: '11111111-1111-4111-8111-111111111111',
      specialty_id: 'spec-screen',
      maintenance_specialties: { title_ar: 'تغيير شاشات أصلية' },
    },
    {
      center_id: '11111111-1111-4111-8111-111111111111',
      specialty_id: 'spec-ic',
      maintenance_specialties: { title_ar: 'صيانة بوردة وIC' },
    },
    // Duplicate row to verify deduplication parity
    {
      center_id: '11111111-1111-4111-8111-111111111111',
      specialty_id: 'spec-screen',
      maintenance_specialties: { title_ar: 'تغيير شاشات أصلية' },
    },
    {
      center_id: 'center-135',
      specialty_id: 'spec-ic',
      maintenance_specialties: { title_ar: 'صيانة بوردة وIC' },
    },
  ];

  return { centers, areas, specialties, links, forceErrorOnId: 'invalid-uuid' };
}

test('1.1: single-center query matches directory across all 29 fields, SEO, JsonLd and cuts scanned rows drastically', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (() => {
    throw new Error('Network call forbidden in isolated mock test');
  }) as typeof fetch;

  try {
    const store = createFixtureStore();
    const dirMock = createIsolatedMockClient(store);
    const singleMock = createIsolatedMockClient(store);

    const targetId = '11111111-1111-4111-8111-111111111111';
    const directory = await fetchMaintenanceDirectory(dirMock.client);
    const fromDirectory = directory.centers.find((c) => c.id === targetId);
    const fromSingle = await fetchMaintenanceCenterById(singleMock.client, targetId);

    assert.ok(fromDirectory, 'directory must include center');
    assert.ok(fromSingle, 'single-center query must return center');

    // Verify ALL 29 PublicMaintenanceCenter fields match identically
    assert.equal(Object.keys(fromSingle).length, 29);
    assert.deepEqual(fromSingle, fromDirectory);

    // Verify SEO metadata & JsonLd projections match 100%
    assert.deepEqual(
      buildSeoAndJsonLdProjection(fromSingle),
      buildSeoAndJsonLdProjection(fromDirectory),
    );

    // Measure actual query count & scanned rows
    assert.equal(dirMock.queries.length, 4, 'directory runs 4 queries');
    const dirCenterRows = dirMock.queries.find((q) => q.table === 'maintenance_centers_public')?.rowsReturned;
    assert.equal(dirCenterRows, 120, 'directory scans 120 center rows');

    assert.equal(singleMock.queries.length, 3, 'single-center with area_id runs 3 point-lookup queries');
    assert.deepEqual(
      singleMock.queries.map((q) => q.table),
      ['maintenance_centers_public', 'maintenance_center_specialties', 'maintenance_areas'],
    );
    assert.equal(singleMock.queries[0].rowsReturned, 1, 'reads exactly 1 center row');
    assert.equal(singleMock.queries[0].limit, null, 'no 120-row directory limit scan');
    assert.equal(
      singleMock.queries.some((q) => q.table === 'maintenance_specialties'),
      false,
      'never scans full specialties catalog',
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('1.1: handles inactive areas, missing area_id, centers beyond 120 cap, missing IDs, blank IDs, and DB errors', async () => {
  const store = createFixtureStore();

  // Inactive area fallback parity
  const dirMock = createIsolatedMockClient(store);
  const inactiveMock = createIsolatedMockClient(store);
  const directory = await fetchMaintenanceDirectory(dirMock.client);
  const inactiveFromDir = directory.centers.find((c) => c.id === '22222222-2222-4222-8222-222222222222');
  const inactiveFromSingle = await fetchMaintenanceCenterById(
    inactiveMock.client,
    '22222222-2222-4222-8222-222222222222',
  );
  assert.deepEqual(inactiveFromSingle, inactiveFromDir);
  assert.equal(inactiveFromSingle?.area_name_ar, 'فيصل');
  assert.equal(inactiveFromSingle?.all_brands, true);

  // Missing area_id skips maintenance_areas query (only 2 queries)
  const noAreaMock = createIsolatedMockClient(store);
  const noAreaCenter = await fetchMaintenanceCenterById(
    noAreaMock.client,
    '33333333-3333-4333-8333-333333333333',
  );
  assert.ok(noAreaCenter);
  assert.equal(noAreaMock.queries.length, 2);
  assert.deepEqual(
    noAreaMock.queries.map((q) => q.table),
    ['maintenance_centers_public', 'maintenance_center_specialties'],
  );

  // Center #135 (beyond 120 directory cap) is found directly!
  assert.equal(directory.centers.find((c) => c.id === 'center-135'), undefined);
  const beyondCapMock = createIsolatedMockClient(store);
  const beyondCapCenter = await fetchMaintenanceCenterById(beyondCapMock.client, 'center-135');
  assert.ok(beyondCapCenter);
  assert.equal(beyondCapCenter.id, 'center-135');
  assert.deepEqual(beyondCapCenter.specialty_titles, ['صيانة بوردة وIC']);

  // Non-existent ID stops after 1 query
  const missingMock = createIsolatedMockClient(store);
  const missing = await fetchMaintenanceCenterById(missingMock.client, 'does-not-exist');
  assert.equal(missing, null);
  assert.equal(missingMock.queries.length, 1);

  // Blank ID issues 0 queries
  const blankMock = createIsolatedMockClient(store);
  assert.equal(await fetchMaintenanceCenterById(blankMock.client, '   '), null);
  assert.equal(blankMock.queries.length, 0);

  // Invalid UUID error returns null safely without throwing
  const errMock = createIsolatedMockClient(store);
  assert.equal(await fetchMaintenanceCenterById(errMock.client, 'invalid-uuid'), null);
  assert.equal(errMock.queries.length, 1);
});

test('1.1: maintenance-data.ts wires React.cache + unstable_cache to fetchMaintenanceCenterById and page.tsx keeps SEO/JsonLd', () => {
  const dataSource = readFileSync('src/lib/maintenance-data.ts', 'utf8');
  assert.match(dataSource, /fetchMaintenanceCenterById/);
  assert.match(dataSource, /import\s*\{\s*cache\s*\}\s*from\s*'react'/);
  assert.match(dataSource, /unstable_cache/);
  assert.doesNotMatch(
    dataSource,
    /getCachedMaintenanceCenterById[\s\S]*getCachedMaintenanceDirectory\(/,
    'single-center loader must no longer delegate to full directory scan',
  );

  const pageSource = readFileSync('src/app/maintenance/[id]/page.tsx', 'utf8');
  assert.match(pageSource, /generateMetadata/);
  assert.match(pageSource, /<JsonLd\s+data=\{localBusinessSchema\}\s*\/>/);
  assert.match(pageSource, /safeDecodeId\(id\)/);
  assert.match(pageSource, /getCachedMaintenanceCenterById\(decodedId\)/);
});

test('Fix #4 (Real SDK): 5xx and network errors throw MaintenanceQueryError instead of returning cacheable null/404', async () => {
  type RouteBehavior = () => Promise<Response>;
  let routeHandler: (url: string) => Promise<Response> = async () =>
    new Response(JSON.stringify({ message: 'Bad Gateway' }), {
      status: 502,
      headers: { 'content-type': 'application/json' },
    });

  const realSupabase = createClient('http://127.0.0.1.invalid', 'offline-test-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (input) => routeHandler(String(input)),
    },
  });
  const queryClient = realSupabase as unknown as MaintenanceQueryClient;

  // 1) HTTP 502 on maintenance_centers_public -> MUST reject (never return null)
  await assert.rejects(
    () => fetchMaintenanceCenterById(queryClient, '11111111-1111-4111-8111-111111111111'),
    (err: unknown) => {
      assert.ok(err instanceof MaintenanceQueryError);
      assert.equal(err.table, 'maintenance_centers_public');
      assert.equal(err.status, 502);
      return true;
    },
  );

  // 2) Network failure (TypeError: fetch failed) -> MUST reject (never return null)
  routeHandler = async () => {
    throw new TypeError('fetch failed');
  };
  await assert.rejects(
    () => fetchMaintenanceCenterById(queryClient, '11111111-1111-4111-8111-111111111111'),
    (err: unknown) => err instanceof MaintenanceQueryError || err instanceof TypeError,
  );

  // 3) Postgres 57014 statement timeout -> MUST reject (never return null)
  routeHandler = async () =>
    new Response(JSON.stringify({ code: '57014', message: 'canceling statement due to statement timeout' }), {
      status: 500,
      headers: { 'content-type': 'application/json' },
    });
  await assert.rejects(
    () => fetchMaintenanceCenterById(queryClient, '11111111-1111-4111-8111-111111111111'),
    (err: unknown) => {
      assert.ok(err instanceof MaintenanceQueryError);
      assert.equal(err.code, '57014');
      return true;
    },
  );

  // 4) 503 on secondary table (maintenance_center_specialties) -> MUST reject (never cache partial center!)
  const validCenterRow = {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'مركز النخبة',
    area_id: 'area-1',
    detailed_address: 'شارع عباس العقاد',
    primary_phone: '01012345678',
  };
  const behaviors: Record<string, RouteBehavior> = {
    center: async () =>
      new Response(JSON.stringify(validCenterRow), {
        status: 200,
        headers: { 'content-type': 'application/vnd.pgrst.object+json' },
      }),
    links: async () =>
      new Response(JSON.stringify({ message: 'Service Unavailable' }), {
        status: 503,
        headers: { 'content-type': 'application/json' },
      }),
    area: async () =>
      new Response(JSON.stringify({ id: 'area-1', name_ar: 'مدينة نصر', governorate: 'القاهرة' }), {
        status: 200,
        headers: { 'content-type': 'application/vnd.pgrst.object+json' },
      }),
  };
  routeHandler = async (url) => {
    if (url.includes('maintenance_centers_public')) return behaviors.center();
    if (url.includes('maintenance_center_specialties')) return behaviors.links();
    return behaviors.area();
  };
  await assert.rejects(
    () => fetchMaintenanceCenterById(queryClient, '11111111-1111-4111-8111-111111111111'),
    (err: unknown) => {
      assert.ok(err instanceof MaintenanceQueryError);
      assert.equal(err.table, 'maintenance_center_specialties');
      assert.equal(err.status, 503);
      return true;
    },
  );

  // 5) Genuine invalid UUID (22P02) STILL returns null cleanly (safe 404)
  routeHandler = async () =>
    new Response(JSON.stringify({ code: '22P02', message: 'invalid input syntax for type uuid' }), {
      status: 400,
      headers: { 'content-type': 'application/json' },
    });
  assert.equal(await fetchMaintenanceCenterById(queryClient, 'not-a-uuid'), null);

  // 6) Cache-rejection verification: persistent 502/503 outage is NOT cached; immediate retry after recovery succeeds
  const cacheMap = new Map<string, PublicMaintenanceCenter | null>();
  const cachedFetch = async (id: string) => {
    if (cacheMap.has(id)) return cacheMap.get(id)!;
    const value = await fetchMaintenanceCenterById(queryClient, id);
    cacheMap.set(id, value);
    return value;
  };

  let upstreamDown = true;
  routeHandler = async (url) => {
    if (url.includes('maintenance_centers_public')) {
      if (upstreamDown) {
        return new Response(JSON.stringify({ message: 'Upstream 502' }), {
          status: 502,
          headers: { 'content-type': 'application/json' },
        });
      }
      return behaviors.center();
    }
    if (url.includes('maintenance_center_specialties')) {
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return behaviors.area();
  };

  await assert.rejects(
    () => cachedFetch('11111111-1111-4111-8111-111111111111'),
    MaintenanceQueryError,
  );
  assert.equal(cacheMap.has('11111111-1111-4111-8111-111111111111'), false, '5xx outage must NOT be cached');

  upstreamDown = false;
  const recovered = await cachedFetch('11111111-1111-4111-8111-111111111111');
  assert.ok(recovered, 'immediate retry after transient 5xx succeeds');
  assert.equal(recovered.name, 'مركز النخبة');
  assert.equal(recovered.area_name_ar, 'مدينة نصر');
});
