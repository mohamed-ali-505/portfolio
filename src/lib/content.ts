// The one place where pages read the content files.
import { getCollection, getEntry } from 'astro:content';
import type { ImageMetadata } from 'astro';

/** The same on all pages of one build: see client/pages.ts. */
export const build = Date.now().toString(36);
export const site = (await getEntry('site', 'site'))!.data;
export const dotLines = (await getEntry('dot', 'dot'))!.data;

const all = (await getCollection('projects', ({ data }) => data.published))
  .sort((a, b) => a.data.order - b.data.order || a.data.title.localeCompare(b.data.title));
export const aiProjects = all.filter((p) => p.data.group === 'ai');
export const projects = [...aiProjects, ...all.filter((p) => p.data.group === 'analysis')];
export type Project = (typeof all)[number];
/** The questions near Dot on the first screen. */
export const questions = site.ideas.askDot ? site.ask.filter((q) => q.link !== '#contact' || site.switches.openToRoles) : [];
/** Everything Dot can say: his own lines, one for each project, four on the page of a project, and one for each stop of the wheel. */
export const allLines: Record<string, string> = {
  ...Object.fromEntries(Object.entries(dotLines).filter(([id]) => !id.startsWith('ask-') || questions.some((q) => q.answer === id))),
  ...Object.fromEntries(projects.flatMap((p) => (p.data.dot ? [[`project-${p.id}`, p.data.dot]] : []))),
  ...Object.fromEntries(projects.flatMap((p) => (p.data.comments ?? []).map((text, i) => [`say-${p.id}-${i}`, text]))),
  ...Object.fromEntries(site.atWork.stops.flatMap((s, i) => (s.dot ? [[`stop-${i}`, s.dot]] : []))),
};
/** The name of a line, or nothing when the content has none: then he only looks. */
export const topic = (id: string) => (id in allLines ? id : '');
export const pageOf = (p: Project) => `/projects/${p.id}/`;

const onGitHub = (href?: string) => !!href?.includes('github.com');
/** The real thing outside this site: its website, its code, or both. */
export const linksOf = ({ data: { website, link } }: Project) => [
  website && { href: website, short: 'Website', long: 'Open the website' },
  link && (onGitHub(link) ? { href: link, short: 'GitHub', long: 'View on GitHub' } : { href: link, short: 'Project', long: 'Open the project' }),
].filter((l) => !!l);
export const isPrivate = (p: Project) => linksOf(p).length === 0;

/** Cuts a text at its links: "work on [SD-ARCH](sd-arch)" links to the page of that project. A hidden project stays plain text. */
export const cut = (text: string) => text.split(/(\[[^\]]+\]\([\w-]+\))/).map((part) => {
  const [, words, id] = part.match(/^\[(.+)\]\((.+)\)$/) ?? [], project = projects.find((p) => p.id === id);
  return { text: words ?? part, href: project && pageOf(project) };
});

export const facts = [...site.hero.facts, ...(site.switches.openToRoles ? [site.hero.openTo] : [])].map((f) => (site.ideas.dotsThatDraw ? f : { ...f, value: f.v1 ?? f.value, draw: undefined }));
export const analysisProjects = all.filter((p) => p.data.group === 'analysis');

export const statusOf = ({ data }: (typeof all)[number]) => data.status ?? (onGitHub(data.link) ? 'Public on GitHub' : undefined);

export const links = {
  ...site.links,
  email: `mailto:${site.links.email}`,
  whatsapp: `${site.links.whatsapp}?text=${encodeURIComponent(site.links.whatsappMessage)}`,
  cv: '/cv.pdf',
};

// Numbered sections, in page order. An empty group disappears and the rest are renumbered.
export const sections = [
  aiProjects.length > 0 && { id: 'work', title: site.work.title },
  { id: 'at-work', title: site.atWork.title },
  { id: 'results', title: site.results.title },
  { id: 'learning', title: site.learning.title },
  analysisProjects.length > 0 && { id: 'data-analysis', title: site.analysis.title },
].filter((s) => s !== false).map((s, i) => ({ ...s, number: String(i + 1).padStart(2, '0') }));

const files = import.meta.glob<ImageMetadata>('../assets/shapes/*.svg', { eager: true, import: 'default' });
export const shape = (name: string): ImageMetadata | undefined => files[`../assets/shapes/${name}.svg`];
