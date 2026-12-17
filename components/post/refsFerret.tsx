import React from 'react';
import type { Reference } from './Article';
import { POST_BY_SLUG } from './posts';

export const FERRET_REFS: Reference[] = [
  {
    n: 1,
    text: <>Cox, R. <em>Regular Expression Matching with a Trigram Index, or How Google Code Search Worked</em>. 2012.</>,
    url: 'https://swtch.com/~rsc/regexp/regexp4.html',
  },
  {
    n: 2,
    text: <>Sourcegraph. <em>Zoekt: fast trigram based code search</em>. See <code>doc/design.md</code>.</>,
    url: 'https://github.com/sourcegraph/zoekt',
  },
  {
    n: 3,
    text: <>Gallant, A. <em>ripgrep</em> and the Rust <code>regex</code> / <code>regex-syntax</code> crates.</>,
    url: 'https://github.com/BurntSushi/ripgrep',
  },
  {
    n: 4,
    text: <>Clem, T. <em>The technology behind GitHub’s new code search</em>. GitHub blog, 2023.</>,
    url: 'https://github.blog/engineering/architecture-optimization/the-technology-behind-githubs-new-code-search/',
  },
  {
    n: 5,
    text: <>Lemire, D., Boytsov, L. and Kurz, N. <em>SIMD Compression and the Intersection of Sorted Integers</em>. Software: Practice and Experience 46(6), 2016.</>,
    url: 'https://arxiv.org/abs/1401.6399',
  },
  {
    n: 6,
    text: <>Brunsfeld, M. et al. <em>Tree-sitter: an incremental parsing system for programming tools</em>.</>,
    url: 'https://tree-sitter.github.io/tree-sitter/',
  },
  {
    n: 7,
    text: <>Git Project. <em>Git index format (DIRC versions 2, 3, and 4)</em>. <code>gitformat-index(5)</code>.</>,
    url: 'https://git-scm.com/docs/gitformat-index',
  },
];

export const FERRET_BIBTEX = `@misc{kryeziu2026ferret,
  title   = {${POST_BY_SLUG.ferret.title}},
  author  = {Kryeziu, Yll},
  year    = {2026},
  month   = {December},
  url     = {https://yllkryeziu.github.io/#work/ferret}
}`;
