export type PostSlug = 'thesis' | 'simd' | 'blj' | 'ferret';

export interface PostLink {
  label: string;
  url: string;
}

export interface PostMeta {
  slug: PostSlug;
  preview: string;
  // Short lowercase name for the card on the home page.
  label: string;
  title: string;
  dek: string;
  date: string;
  readingTime: string;
  sortDate: number;
  href?: string;
  repo?: PostLink;
  extraLinks?: PostLink[];
}

export const POSTS: PostMeta[] = [
  {
    slug: 'ferret',
    preview: 'work/ferret.jpg',
    label: 'code search for coding agents',
    title: 'How code search works, and what coding agents actually need from it',
    dek: 'Coding agents navigate a repository by searching it roughly ten times per task—often four at once, in separate git worktrees. I built Ferret, a trigram search engine designed for that workload, and tested whether real agents actually benefit.',
    date: 'October 2026',
    readingTime: '11 min read',
    sortDate: 202610,
    repo: { label: 'ferret', url: 'https://github.com/yllkryeziu/ferret' },
  },
  {
    slug: 'blj',
    preview: 'work/mario.jpg',
    label: 'breaking super mario 64 with rl',
    title: 'How much help does reinforcement learning need to break Super Mario 64?',
    dek: 'I trained 24 PPO agents across four reward functions to climb Peach’s endless staircase. Rewarding backward speed solved 6 of 6; rewarding height solved 0 of 6; and one agent rediscovered the backwards long jump with no hint at all.',
    date: 'September 2026',
    readingTime: '9 min read',
    sortDate: 202609,
    repo: { label: 'mario-blj', url: 'https://github.com/yllkryeziu/mario-blj' },
  },
  {
    slug: 'thesis',
    preview: 'work/distillation.jpg',
    label: 'models teaching themselves to reason adaptively',
    title: 'On-policy self-distillation for adaptive compute',
    dek: 'Reasoning models spend thousands of tokens double-checking trivial math. I let a frozen model judge and compress its own traces, then distilled that conciseness back into its weights—with no reward model, no difficulty labels, and no ground-truth answers.',
    date: 'February 2026',
    readingTime: '7 min read',
    sortDate: 202602,
    repo: { label: 'rewritebench', url: 'https://github.com/yllkryeziu/rewritebench' },
    extraLinks: [
      { label: 'nvidia-rl', url: 'https://github.com/yllkryeziu/nvidia-rl' },
    ],
  },
  {
    slug: 'simd',
    preview: 'work/jni.jpg',
    label: 'what crossing jni actually costs',
    title: 'What crossing the JNI boundary actually costs',
    dek: 'Calling simdjson from Java runs 5.2× faster than Jackson and allocates roughly a million times less heap. One JNI call costs only 10 nanoseconds—so the real design constraint isn’t the boundary, it’s how often your API makes you cross it.',
    date: 'October 2025',
    readingTime: '8 min read',
    sortDate: 202510,
    repo: { label: 'simdjson-jni', url: 'https://github.com/yllkryeziu/simdjson-jni' },
  },
];

export const POST_BY_SLUG: Record<PostSlug, PostMeta> = POSTS.reduce(
  (acc, post) => ({ ...acc, [post.slug]: post }),
  {} as Record<PostSlug, PostMeta>,
);

export function postSlugFromHash(hash: string): PostSlug | null {
  const match = hash.match(/^#(?:work|blog)\/([a-z]+)$/i);
  return POSTS.find(post => post.slug === match?.[1].toLowerCase())?.slug ?? null;
}
