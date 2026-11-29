# booqi Biznes — kömək mərkəzi (doc.getbooqi.tech)

Static help center for salons, built with Astro Starlight (Pagefind offline search). Azerbaijani only.

- Build: `npm install` (repo root) → `npm run build -w apps/docs` → static site in `apps/docs/dist/`
- Dev: `npm run dev -w apps/docs` (http://localhost:4325)
- Link check after build: `npm run check:links -w apps/docs`
- Pages: `src/content/docs/<bölmə>/*.mdx` · screenshots: `src/assets/screens/<bölmə>/*.webp` (real captures of the business app web export in Demo mode) · component `src/components/Shot.astro` (caption + numbered markers).
- Serve `dist/` as plain static files; unknown paths should return `404.html`.
