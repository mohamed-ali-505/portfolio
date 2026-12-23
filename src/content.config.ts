// The rules for the content files. A wrong field stops the build with one of these messages.
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { icons } from './lib/icons';

const text = (name: string) => z.string({ error: `"${name}" is missing or is not text. Write it like this: ${name}: "your text"` }).min(1, `"${name}" is empty.`);
const number = (name: string) => text(name).includes('{n}', { error: `"${name}" needs {n}: the number comes there.` });
const list = <T extends z.ZodType>(item: T, name: string) => z.array(item, { error: `"${name}" must be a list. Look at the other entries for an example.` });
// Catches typos: a field name that does not exist is an error, not silently ignored.
const only = <T extends z.ZodRawShape>(shape: T) => z.strictObject(shape, {
  error: (issue) => issue.code === 'unrecognized_keys'
    ? `Unknown field: ${issue.keys.join(', ')}. Check the spelling. Allowed here: ${Object.keys(shape).join(', ')}.`
    : 'This part is missing or is not written as fields with values.',
});
const yesNo = (name: string) => z.boolean({ error: `"${name}" must be true or false, without quotes.` });

const projects = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/projects' }),
  schema: ({ image }) => only({
    title: text('title'),
    line: text('line'),
    dot: text('dot').optional(),
    comments: z.array(text('comments'), { error: '"comments" must be a list of four sentences for Dot.' }).length(4, '"comments" needs four sentences: at the top, beside the picture, at the results, at the end.').optional(),
    group: z.enum(['ai', 'analysis'], { error: '"group" must be ai or analysis.' }),
    order: z.number({ error: '"order" must be a number, without quotes. 1 comes first.' }).default(99),
    published: yesNo('published'),
    tools: list(z.string(), 'tools').default([]),
    link: z.url({ error: '"link" must be a full address that starts with https://' }).optional(),
    website: z.url({ error: '"website" must be a full address that starts with https://' }).optional(),
    images: list(image(), 'images').default([]),
    icon: z.enum(icons, { error: `"icon" must be one of: ${icons.join(', ')}. Or delete the line to use the default one.` }).default('default'),
    headline: text('headline').optional(),
    role: text('role').optional(),
    status: text('status').optional(),
    imageNote: text('imageNote').optional(),
  }).refine((p) => p.group !== 'analysis' || !p.published || p.images.length > 0, { error: 'A project in the analysis group needs at least one image, or published: false.', path: ['images'] }),
});

const fact = only({ label: text('label'), value: text('value'), v1: text('v1').optional(), draw: z.enum(['mountain', 'timeline', 'groups', 'clouds'], { error: '"draw" must be mountain, timeline, groups or clouds.' }).optional() });
const gameTexts = ['invite', 'title', 'lead', 'you', 'model', 'round', 'end', 'question', 'yes', 'no', 'pick', 'same', 'other', 'came', 'both', 'onlyYou', 'onlyModel', 'nobody', 'next', 'last', 'score', 'truth', 'again', 'note', 'credit'] as const;
const visitTexts = ['button', 'title', 'privacy', 'short', 'picture', 'start', 'now', 'stop', 'time', 'stay', 'looked', 'joke', 'save', 'close'] as const;
const visitPlaces = ['top', 'work', 'pages', 'belief', 'reel', 'at-work', 'tools', 'results', 'learning', 'data-analysis', 'contact'] as const; // in the order of the page
const site = defineCollection({
  loader: glob({ pattern: 'site.yaml', base: './src/content' }),
  schema: only({
    switches: only({ openToRoles: yesNo('openToRoles'), showMountainLogo: yesNo('showMountainLogo') }),
    ideas: only({ speech: yesNo('speech'), effects: yesNo('effects'), comeApart: yesNo('comeApart'), newWheel: yesNo('newWheel'), dotsThatDraw: yesNo('dotsThatDraw'), askDot: yesNo('askDot'), thirtySeconds: yesNo('thirtySeconds'), softPages: yesNo('softPages'), companyLink: yesNo('companyLink'), beatTheModel: yesNo('beatTheModel'), shapes: yesNo('shapes'), drawTheGuess: yesNo('drawTheGuess'), playWithDot: yesNo('playWithDot'), missingPoints: yesNo('missingPoints'), visitAsData: yesNo('visitAsData'), radio: yesNo('radio'), dataView: yesNo('dataView'), sleep: yesNo('sleep'), pastimes: yesNo('pastimes'), showroom: yesNo('showroom'), remarks: yesNo('remarks') }),
    page: only({ title: text('title'), description: text('description') }),
    links: only({
      email: z.email({ error: '"email" is not a valid email address.' }),
      whatsapp: z.url({ error: '"whatsapp" must start with https://wa.me/' }),
      whatsappMessage: text('whatsappMessage'),
      github: z.url({ error: '"github" must start with https://' }),
      linkedin: z.url({ error: '"linkedin" must start with https://' }),
    }),
    company: only({ whatsapp: text('whatsapp'), email: text('email') }),
    terminal: only({
      title: text('title'), command: text('command'), ready: text('ready'),
      lines: list(z.tuple([z.string(), z.string(), z.string()], { error: 'Each terminal line needs three texts: ["✔", "name", "value"]' }), 'lines'),
    }),
    hero: only({ name: text('name'), role: text('role'), line: text('line'), text: text('text'), facts: list(fact, 'facts'), openTo: fact }),
    ask: list(only({ question: text('question'), answer: z.string().startsWith('ask-'), link: text('link'), linkText: text('linkText') }), 'ask'),
    hurry: only({ button: text('button'), line: text('line'), projects: list(only({ project: text('project'), result: text('result') }), 'projects'), skills: list(z.string(), 'skills') }),
    work: only({ title: text('title'), text: text('text') }),
    belief: list(z.string(), 'belief'),
    atWork: only({ title: text('title'), job: text('job'), dates: text('dates'), stops: list(only({ title: text('title'), text: text('text'), dot: text('dot').optional() }), 'stops') }),
    tools: only({ title: text('title'), list: list(z.string(), 'list') }),
    results: only({ title: text('title'), note: text('note'), list: list(only({ number: text('number'), label: text('label'), text: text('text') }), 'list') }),
    learning: only({
      title: text('title'),
      milestones: list(only({ dates: text('dates'), title: text('title'), place: text('place'), text: text('text') }), 'milestones'),
      certificates: list(only({ title: text('title'), issuer: text('issuer'), link: z.url({ error: '"link" must be a full address that starts with https://' }).optional() }), 'certificates'),
      languages: list(only({ name: text('name'), letters: text('letters'), level: text('level') }), 'languages'),
    }),
    radio: only({ hint: text('hint'), found: text('found'), dial: text('dial'), noise: text('noise'), weak: text('weak'), mostly: text('mostly'), almost: text('almost'), clear: text('clear') }),
    game: only({
      ...Object.fromEntries(gameTexts.map((name) => [name, text(name)])) as Record<(typeof gameTexts)[number], ReturnType<typeof text>>,
      facts: only({ age: text('age'), days: text('days'), before: text('before'), reminder: text('reminder'), score: text('score') }),
      missed: only({ word: text('word'), line: text('line') }),
    }),
    analysis: only({ title: text('title') }),
    points: only({ whatsapp: text('whatsapp'), button: text('button'), close: text('close'), outlier: text('outlier'), bug: text('bug'), morse: text('morse'), morseText: text('morseText'), count: text('count'), again: text('again'), fill: text('fill'), empty: text('empty') }),
    showroom: only({
      link: text('link'), title: text('title'), text: text('text'), start: text('start'), back: text('back'), next: text('next'),
      groups: list(only({ title: text('title'), list: list(only({ do: z.enum(['pie', 'cup', 'pharaoh', 'planet', 'disco', 'football', 'duck', 'jump', 'high', 'fall', 'glasses', 'apart', 'talk', 'book', 'laptop', 'sleep', 'morse', 'portrait']), name: text('name'), how: text('how') }), 'list') }), 'groups'),
    }),
    guess: only({
      title: text('title'), text: text('text'), hint: text('hint'), keys: text('keys'), axis: text('axis'), real: text('real'), yours: text('yours'), empty: text('empty'),
      left: number('left'), ready: text('ready'), show: text('show'), again: text('again'),
      off: number('off'), offText: text('offText'), direction: number('direction'), directionNone: text('directionNone'), simple: number('simple'),
    }),
    visit: only({
      ...Object.fromEntries(visitTexts.map((name) => [name, text(name)])) as Record<(typeof visitTexts)[number], ReturnType<typeof text>>,
      jokes: list(z.string(), 'jokes').min(1, '"jokes" needs at least one.'),
      places: only(Object.fromEntries(visitPlaces.map((name) => [name, text(name)])) as Record<(typeof visitPlaces)[number], ReturnType<typeof text>>),
    }),
    dataView: only({ button: text('button'), key: text('key'), back: text('back'), on: text('on'), off: text('off') }),
    contact: only({ title: text('title'), text: text('text') }),
    footer: only({ left: text('left'), right: text('right') }),
  }),
});

export const dotIds = ['intro-1', 'intro-2', 'hero-1', 'hero-idle', 'work-1', 'belief-1', 'reel-1', 'mountain-1', 'results-1', 'edu-1', 'end-1', 'near-1', 'near-2', 'click-1', 'click-2', 'menu-1', 'back-1', 'cv-1', '404-1', 'hero-team', 'fall-1', 'throw-1', 'kick-1', 'idle-2', 'idle-3', 'idle-4', 'idle-5', 'idle-6', 'click-3', 'throw-2', 'kick-2', 'data-2', 'missing-1', 'found-1', 'found-2', 'found-3', 'found-4', 'found-5', 'hint-bug-1', 'hint-bug-2', 'hint-late-1', 'hint-late-2', 'hint-outlier-1', 'hint-outlier-2', 'hint-signal-1', 'hint-signal-2', 'hint-terminal-1', 'hint-terminal-2', 'whole-1', 'visit-1', 'data-1', 'sleep-1', 'book-1', 'laptop-1', 'show-1', 'copy-1', 'night-1', 'game-win', 'game-lose', 'game-draw', 'guess-near', 'guess-far', 'ask-why', 'ask-best', 'ask-work', 'ask-free'] as const;
export type DotLine = (typeof dotIds)[number];
const dot = defineCollection({
  loader: glob({ pattern: 'dot.yaml', base: './src/content' }),
  schema: only(Object.fromEntries(dotIds.map((id) => [id, text(id)])) as Record<DotLine, ReturnType<typeof text>>),
});

export const collections = { projects, site, dot };
