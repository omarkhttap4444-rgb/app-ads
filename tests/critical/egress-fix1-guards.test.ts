import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function assertAllLinksDisablePrefetch(relPath: string) {
  const source = readFileSync(resolve(process.cwd(), relPath), 'utf8');
  const linkTags = source.match(/<Link\b[\s\S]*?>/g) ?? [];
  assert.ok(linkTags.length > 0, `Expected at least one <Link> in ${relPath}`);
  for (const tag of linkTags) {
    assert.match(
      tag,
      /\bprefetch=\{false\}/,
      `Every <Link> in ${relPath} must disable automatic prefetching to prevent Supabase egress storms: ${tag.slice(0, 120)}`,
    );
  }
}

test('Fix #1: ProductCard, Home, and Mobiles catalog links disable Next.js auto-prefetch', () => {
  assertAllLinksDisablePrefetch('src/components/ProductCard.tsx');
  assertAllLinksDisablePrefetch('src/app/page.tsx');
  assertAllLinksDisablePrefetch('src/app/mobiles/page.tsx');
});

test('Fix #1: ProductComments skips initial Supabase fetch when initialCount is 0 and starts on first submit', () => {
  const source = readFileSync(
    resolve(process.cwd(), 'src/components/ProductComments.tsx'),
    'utf8',
  );
  assert.match(source, /useState\(initialCount > 0\)/);
  assert.match(source, /if \(initialCount > 0\)/);
  assert.match(source, /if \(!startedRef\.current\)/);
  assert.match(source, /await controllerRef\.current\?\.start\(\)/);
});

test('Fix #1 guard: ProductViewCounter preserves original view recording without sessionStorage blocking', () => {
  const source = readFileSync(
    resolve(process.cwd(), 'src/components/ProductViewCounter.tsx'),
    'utf8',
  );
  assert.doesNotMatch(source, /sessionStorage/);
  assert.doesNotMatch(source, /VIEW_DEDUP_TTL_MS/);
  assert.match(source, /increment_product_views/);
});
