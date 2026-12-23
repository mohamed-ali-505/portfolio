// The list of pages for search engines. The address comes from "site" in astro.config.mjs.
import { pageOf, projects } from '../lib/content';

export const GET = ({ site }: { site: URL }) => new Response(
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', ...projects.map(pageOf)].map((path) => `<url><loc>${new URL(path, site)}</loc></url>`).join('')}</urlset>\n`,
  { headers: { 'Content-Type': 'application/xml' } });
