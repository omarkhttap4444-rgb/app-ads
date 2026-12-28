import type { MetadataRoute } from 'next';

import { SAUDI_MARKET_ENABLED } from '@/lib/market-config';
import { SITE_URL } from '@/lib/seo';

const BLOCKED_SCRAPER_BOTS = [
  'Bytespider',
  'AhrefsBot',
  'SemrushBot',
  'MJ12bot',
  'DotBot',
  'BLEXBot',
  'PetalBot',
  'GPTBot',
  'ChatGPT-User',
  'CCBot',
  'ClaudeBot',
  'anthropic-ai',
  'Amazonbot',
  'Meta-ExternalAgent',
  'DataForSeoBot',
  'YandexBot',
  'Sogou',
  'PerplexityBot',
  'OAI-SearchBot',
  'Diffbot',
  'Scrapy',
  'Barkrowler',
  'SeznamBot',
  'Applebot-Extended',
] as const;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/auth/',
          '/chat',
          '/favorites',
          '/login',
          '/signup',
          '/forgot-password',
          '/reset-password',
          '/profile$',
          '/notifications',
          '/mobiles/add',
          '/mobiles?*q=*',
          '/mobiles?*sort=*',
          '/mobiles?*condition=*',
          '/mobiles?*page=*',
          '/maintenance?*q=*',
          ...(SAUDI_MARKET_ENABLED ? [] : ['/mobiles?*country=SA*']),
        ],
      },
      {
        userAgent: 'Mediapartners-Google',
        allow: '/',
      },
      ...BLOCKED_SCRAPER_BOTS.map((userAgent) => ({
        userAgent,
        disallow: '/',
      })),
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
