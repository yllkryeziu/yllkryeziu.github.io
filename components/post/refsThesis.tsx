import React from 'react';
import type { Reference } from './Article';
import { POST_BY_SLUG } from './posts';

export const THESIS_REFS: Reference[] = [
  {
    n: 1,
    text: <>Wei, J. et al. <em>Chain-of-Thought Prompting Elicits Reasoning in Large Language Models</em>. NeurIPS, 2022.</>,
    url: 'https://arxiv.org/abs/2201.11903',
  },
  {
    n: 2,
    text: <>DeepSeek-AI. <em>DeepSeek-R1: Incentivizing Reasoning Capability in LLMs via Reinforcement Learning</em>. 2025.</>,
    url: 'https://arxiv.org/abs/2501.12948',
  },
  {
    n: 3,
    text: <>OpenAI. <em>Learning to Reason with LLMs</em>. 2024.</>,
    url: 'https://openai.com/index/learning-to-reason-with-llms/',
  },
  {
    n: 4,
    text: <>Chen, X. et al. <em>Do NOT Think That Much for 2+3=? On the Overthinking of o1-Like LLMs</em>. 2024.</>,
    url: 'https://arxiv.org/abs/2412.21187',
  },
  {
    n: 5,
    text: <>Lee, A., Che, E. and Peng, T. <em>How Well do LLMs Compress Their Own Chain-of-Thought? A Token Complexity Approach</em>. 2025.</>,
    url: 'https://arxiv.org/abs/2503.01141',
  },
  {
    n: 6,
    text: <>Madaan, A. et al. <em>Self-Refine: Iterative Refinement with Self-Feedback</em>. NeurIPS, 2023.</>,
    url: 'https://arxiv.org/abs/2303.17651',
  },
  {
    n: 7,
    text: <>Qwen Team. <em>Qwen3 Technical Report</em>. 2025.</>,
    url: 'https://arxiv.org/abs/2505.09388',
  },
  {
    n: 8,
    text: <>OpenThoughts Team. <em>OpenThoughts-114k</em>. Hugging Face dataset, 2025.</>,
    url: 'https://huggingface.co/datasets/open-thoughts/OpenThoughts-114k',
  },
  {
    n: 9,
    text: <>Agarwal, R. et al. <em>On-Policy Distillation of Language Models: Learning from Self-Generated Mistakes</em>. ICLR, 2024.</>,
    url: 'https://arxiv.org/abs/2306.13649',
  },
  {
    n: 10,
    text: <>Lu, K. and Thinking Machines Lab. <em>On-Policy Distillation</em>. 2025.</>,
    url: 'https://thinkingmachines.ai/blog/on-policy-distillation',
  },
  {
    n: 11,
    text: <>Hinton, G., Vinyals, O. and Dean, J. <em>Distilling the Knowledge in a Neural Network</em>. 2015.</>,
    url: 'https://arxiv.org/abs/1503.02531',
  },
];

export const THESIS_BIBTEX = `@thesis{kryeziu2026adaptive,
  title  = {${POST_BY_SLUG.thesis.title}},
  author = {Kryeziu, Yll},
  school = {Technical University of Munich},
  type   = {Bachelor's Thesis},
  year   = {2026},
  month  = {March},
  url    = {https://yllkryeziu.github.io/#work/thesis}
}`;
