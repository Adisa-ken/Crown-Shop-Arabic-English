import fs from 'node:fs';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

interface SitemapConfigFile {
  hostname?: string;
  routes?: { path: string; changefreq?: string; priority?: number }[];
}

interface ExtractedBrandMeta {
  businessName: string;
  shortName: string;
  tagline: string;
  themeColor: string;
  backgroundColor: string;
}

function readBrandMetadata(rootDir: string): ExtractedBrandMeta {
  const fallback: ExtractedBrandMeta = {
    businessName: 'Smartcuts Barbershop',
    shortName: 'Smartcuts',
    tagline: 'Precision cuts, hot towel shaves, and modern grooming in Riyadh.',
    themeColor: '#d97706',
    backgroundColor: '#080706',
  };

  const brandPath = path.resolve(rootDir, 'src/brand.js');
  if (!fs.existsSync(brandPath)) return fallback;

  try {
    const raw = fs.readFileSync(brandPath, 'utf-8');
    const nameMatch = raw.match(/businessName:\s*["']([^"']+)["']/);
    const taglineMatch = raw.match(/tagline:\s*["']([^"']+)["']/);
    const accentMatch = raw.match(/accentSolid:\s*["']([^"']+)["']/);
    const businessName = nameMatch?.[1]?.trim() || fallback.businessName;
    const compact = businessName.replace(/\s+/g, '');
    const shortName =
      businessName.length <= 12
        ? businessName
        : compact.length <= 12
        ? compact
        : businessName.slice(0, 12).trim();

    return {
      businessName,
      shortName,
      tagline: taglineMatch?.[1]?.trim() || fallback.tagline,
      themeColor: accentMatch?.[1]?.trim() || fallback.themeColor,
      backgroundColor: '#080706',
    };
  } catch {
    return fallback;
  }
}

function buildSitemapFromConfig(rootDir: string, requestOrigin?: string): string {
  const configPath = path.resolve(rootDir, 'sitemap.config.json');
  let config: SitemapConfigFile = {
    hostname: 'https://smartcuts-riyadh-booking.web.app',
    routes: [{ path: '/', changefreq: 'daily', priority: 1.0 }],
  };
  if (fs.existsSync(configPath)) {
    try {
      config = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as SitemapConfigFile;
    } catch {
      // use default config
    }
  }
  const baseUrl = (requestOrigin || config.hostname || 'https://smartcuts-riyadh-booking.web.app').replace(/\/+$/, '');
  const lastmod = new Date().toISOString().slice(0, 10);
  const routes = config.routes || [{ path: '/', changefreq: 'daily', priority: 1.0 }];
  const entries = routes
    .map((r) => {
      const loc = r.path === '/' ? `${baseUrl}/` : `${baseUrl}${r.path}`;
      return [
        '  <url>',
        `    <loc>${loc}</loc>`,
        `    <lastmod>${lastmod}</lastmod>`,
        `    <changefreq>${r.changefreq || 'weekly'}</changefreq>`,
        `    <priority>${(r.priority ?? 0.8).toFixed(1)}</priority>`,
        '  </url>',
      ].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    entries,
    '</urlset>',
  ].join('\n');
}

function sitemapGeneratorPlugin(): Plugin {
  let rootDir = process.cwd();
  return {
    name: 'crown-blade-sitemap-generator',
    configResolved(resolved) {
      rootDir = resolved.root;
    },
    configureServer(server) {
      server.middlewares.use('/sitemap.xml', (req, res) => {
        const host = req.headers.host;
        const origin = host ? `https://${host}` : undefined;
        const xml = buildSitemapFromConfig(rootDir, origin);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/xml; charset=utf-8');
        res.end(xml);
      });
    },
    generateBundle() {
      const xml = buildSitemapFromConfig(rootDir);
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: xml,
      });
    },
  };
}

const brandMeta = readBrandMetadata(import.meta.dirname);

export default defineConfig({
  base: '/',
  plugins: [
    react(),
    tailwindcss(),
    sitemapGeneratorPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'icon.svg',
        'apple-touch-icon.png',
        'pwa-192x192.png',
        'pwa-512x512.png',
        'pwa-maskable-512x512.png',
        'firebase-messaging-sw.js',
      ],
      manifest: {
        id: '/',
        name: `${brandMeta.businessName} — Book Your Cut`,
        short_name: brandMeta.shortName,
        description: brandMeta.tagline,
        theme_color: brandMeta.themeColor,
        background_color: brandMeta.backgroundColor,
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
        navigateFallbackDenylist: [/^\/firebase-messaging-sw\.js$/, /^\/sitemap\.xml$/],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'gstatic-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      devOptions: {
        enabled: false,
        type: 'module',
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    hmr: process.env.DISABLE_HMR !== 'true',
    watch: process.env.DISABLE_HMR === 'true' ? null : {},
  },
});
