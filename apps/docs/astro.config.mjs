// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

const group = (label, dir) => ({ label, collapsed: false, items: [{ autogenerate: { directory: dir } }] });

export default defineConfig({
  site: 'https://doc.getbooqi.tech',
  trailingSlash: 'ignore',
  integrations: [
    starlight({
      title: 'booqi Biznes — Kömək mərkəzi',
      description: 'booqi Business tətbiqi üçün addım-addım bələdçilər: salon, xidmətlər, komanda, təqvim, müştərilər, kassa və marketinq.',
      logo: { light: './src/assets/logo-light.svg', dark: './src/assets/logo-dark.svg', alt: 'booqi', replacesTitle: true },
      favicon: '/favicon.ico',
      head: [
        { tag: 'link', attrs: { rel: 'icon', href: '/favicon.png', type: 'image/png', sizes: '192x192' } },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' } },
        { tag: 'meta', attrs: { name: 'theme-color', content: '#5B3FD6' } },
      ],
      defaultLocale: 'root',
      locales: { root: { label: 'Azərbaycanca', lang: 'az' } },
      customCss: ['./src/styles/booqi.css'],
      lastUpdated: false,
      pagination: true,
      tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 3 },
      sidebar: [
        group('Başlanğıc', 'baslangic'),
        group('Salon', 'salon'),
        group('Xidmətlər', 'xidmetler'),
        group('Komanda', 'komanda'),
        group('Təqvim və rezervlər', 'teqvim'),
        group('Müştərilər', 'musteriler'),
        group('Kassa və maliyyə', 'kassa'),
        group('Marketinq', 'marketinq'),
        { label: 'Mesajlar və bildirişlər', slug: 'mesajlar-bildirisler' },
        group('Ayarlar', 'ayarlar'),
        { label: 'Dəstək və əlaqə', slug: 'destek' },
        { label: 'Tez-tez verilən suallar', slug: 'faq' },
      ],
    }),
  ],
});
