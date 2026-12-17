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
    label: 'code search for agent swarms',
    title: 'Code search for agent swarms',
    dek: 'ripgrep is built for one search at a time: it spawns a thread per core and walks every file on disk. When four coding agents search separate git worktrees in parallel, those scans collide on CPU cores and filesystem locks. Here is how Ferret shares one trigram and tree-sitter index across worktrees behind a drop-in rg shim.',
    date: 'December 2026',
    readingTime: '8 min read',
    sortDate: 202612,
    repo: { label: 'ferret', url: 'https://github.com/yllkryeziu/ferret' },
  },
  {
    slug: 'blj',
    preview: 'work/mario.jpg',
    label: 'breaking super mario 64 with rl',
    title: 'How much help does reinforcement learning need to break Super Mario 64?',
    dek: 'I trained 24 PPO agents under four reward functions on Peach’s endless staircase. Every seed rewarded for backward speed reached the top landing; none rewarded for height did; one seed found the backwards long jump with only a reward for finishing.',
    date: 'September 2026',
    readingTime: '8 min read',
    sortDate: 202609,
    repo: { label: 'mario-blj', url: 'https://github.com/yllkryeziu/mario-blj' },
  },
  {
    slug: 'thesis',
    preview: 'work/distillation.jpg',
    label: 'models teaching themselves to reason adaptively',
    title: 'On-policy self-distillation for adaptive compute',
    dek: 'Reasoning models spend thousands of tokens double-checking routine math. I asked a frozen model to rewrite its own traces to fit problem difficulty, then distilled that behavior back into the weights with no reward model, difficulty labels, or ground-truth answers.',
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
    title: 'What crossing the JNI boundary costs',
    dek: 'Reaching simdjson from Java parses 5.2× faster than Jackson and allocates about a million times less heap. One JNI call takes 10 nanoseconds, so call frequency matters far more than the boundary itself.',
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
