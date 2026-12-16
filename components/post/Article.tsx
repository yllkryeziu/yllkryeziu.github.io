import React, { useEffect, useId, useState } from 'react';
import type { PostLink } from './posts';
import './BlogDesign.css';

export interface Reference {
  n: number;
  text: React.ReactNode;
  url: string;
}

export interface TocEntry {
  id: string;
  label: string;
}

interface ArticleProps {
  onBack: () => void;
  isDark?: boolean;
  toggleTheme?: () => void;
  title: string;
  dek?: string;
  date: string;
  readingTime?: string;
  repo?: PostLink;
  extraLinks?: PostLink[];
  toc: TocEntry[];
  children: React.ReactNode;
}

function scrollToSection(id: string) {
  const heading = document.getElementById(id);
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  heading.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    block: 'start',
  });
}

function useActiveSection(ids: string[]): string | null {
  const [active, setActive] = useState<string | null>(ids[0] ?? null);

  useEffect(() => {
    const headings = ids
      .map(id => document.getElementById(id))
      .filter((element): element is HTMLElement => element !== null);
    if (headings.length === 0) return;

    const onScroll = () => {
      if (window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
        setActive(headings[headings.length - 1].id);
        return;
      }
      const cutoff = window.innerHeight * 0.32;
      let current = headings[0].id;
      for (const heading of headings) {
        if (heading.getBoundingClientRect().top <= cutoff) current = heading.id;
      }
      setActive(current);
    };
    const observer = new IntersectionObserver(onScroll, {
      rootMargin: '-32% 0px -62% 0px',
      threshold: [0, 1],
    });
    headings.forEach(heading => observer.observe(heading));
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  }, [ids.join('|')]);

  return active;
}

function useReadingProgress(): number {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return progress;
}

const TocList: React.FC<{ entries: TocEntry[]; active: string | null; onSelect?: () => void }> = ({
  entries, active, onSelect,
}) => (
  <ol>
    {entries.map((entry, index) => (
      <li key={entry.id} className={active === entry.id ? 'on' : undefined}>
        <a
          href={`#${entry.id}`}
          aria-current={active === entry.id ? 'location' : undefined}
          onClick={event => {
            event.preventDefault();
            scrollToSection(entry.id);
            onSelect?.();
          }}
        >
          <span className="num">{String(index + 1).padStart(2, '0')}</span>
          <span className="label">{entry.label}</span>
        </a>
      </li>
    ))}
  </ol>
);

const Rail: React.FC<{
  entries: TocEntry[];
  onBack: () => void;
  isDark?: boolean;
  toggleTheme?: () => void;
}> = ({ entries, onBack, isDark, toggleTheme }) => {
  const active = useActiveSection(entries.map(entry => entry.id));
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <aside className="post-rail">
      <div className="post-rail-actions">
        <button type="button" onClick={onBack} className="post-rail-back">← Home</button>
        {toggleTheme && (
          <button
            type="button"
            onClick={toggleTheme}
            className="post-rail-theme"
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {isDark ? 'Light' : 'Dark'}
          </button>
        )}
      </div>

      {/* Desktop sticky TOC */}
      <nav className="post-rail-toc post-rail-toc-desktop" aria-label="Table of contents">
        <div className="post-rail-label">Contents</div>
        <TocList entries={entries} active={active} />
      </nav>

      {/* Mobile compact collapsible TOC */}
      <div className="post-rail-toc-mobile">
        <button
          type="button"
          className="post-toc-toggle"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen(open => !open)}
        >
          <span>Contents</span>
          <span className="post-toc-chevron" aria-hidden="true">{mobileOpen ? '−' : '+'}</span>
        </button>
        {mobileOpen && (
          <nav className="post-rail-toc" aria-label="Table of contents">
            <TocList entries={entries} active={active} onSelect={() => setMobileOpen(false)} />
          </nav>
        )}
      </div>
    </aside>
  );
};

const Article: React.FC<ArticleProps> = ({
  onBack, isDark, toggleTheme, title, dek, date, readingTime, repo, extraLinks, toc, children,
}) => {
  const progress = useReadingProgress();
  const links = [...(repo ? [repo] : []), ...(extraLinks ?? [])];

  useEffect(() => {
    const previous = document.title;
    document.title = `${title} — Yll Kryeziu`;
    return () => { document.title = previous; };
  }, [title]);

  return (
    <article className="post">
      <div className="post-progress" aria-hidden="true">
        <div className="post-progress-bar" style={{ transform: `scaleX(${progress})` }} />
      </div>

      <header className="post-head">
        <div className="post-head-inner">
          <div className="post-mobile-bar">
            <button type="button" onClick={onBack} className="post-rail-back">← Home</button>
            {toggleTheme && (
              <button
                type="button"
                onClick={toggleTheme}
                className="post-rail-theme"
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              >
                {isDark ? 'Light' : 'Dark'}
              </button>
            )}
          </div>
          <h1 className="post-title">{title}</h1>
          {dek && <p className="post-dek">{dek}</p>}
          <div className="post-byline">
            <div>
              <div className="byline-label">Author</div>
              <div className="byline-value">Yll Kryeziu</div>
            </div>
            <div>
              <div className="byline-label">Published</div>
              <div className="byline-value">
                {date}
                {readingTime && <span className="byline-muted"> · {readingTime}</span>}
              </div>
            </div>
            {links.length > 0 && (
              <div>
                <div className="byline-label">Code</div>
                <div className="byline-value byline-links">
                  {links.map((link, i) => (
                    <React.Fragment key={link.url}>
                      {i > 0 && <span className="byline-sep">·</span>}
                      <a href={link.url} target="_blank" rel="noopener noreferrer">{link.label} ↗</a>
                    </React.Fragment>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="post-shell">
        <Rail entries={toc} onBack={onBack} isDark={isDark} toggleTheme={toggleTheme} />
        <div className="post-body">{children}</div>
      </div>
    </article>
  );
};

export const H2: React.FC<{ id: string; children: React.ReactNode }> = ({ id, children }) => (
  <h2 id={id}>{children}</h2>
);

export const H3: React.FC<{ id?: string; children: React.ReactNode }> = ({ id, children }) => (
  <h3 id={id}>{children}</h3>
);

export const Note: React.FC<{ label?: string; children: React.ReactNode }> = ({ label, children }) => (
  <aside className="post-note">
    {label && <span className="note-label">{label}</span>}
    {children}
  </aside>
);

export const PullQuote: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <blockquote className="post-pull">{children}</blockquote>
);

export const KeyStats: React.FC<{ items: { label: string; value: string; sub?: string }[] }> = ({ items }) => (
  <div className="post-keys">
    {items.map(item => (
      <div className="cell" key={item.label}>
        <div className="k">{item.label}</div>
        <div className="v">{item.value}</div>
        {item.sub && <div className="s">{item.sub}</div>}
      </div>
    ))}
  </div>
);

/**
 * Distill / Tufte-style margin sidenote.
 * On wide screens (>= 1201px) it floats neatly into the right rail aligned with its sentence,
 * stacking cleanly without overlap. On narrow screens, tapping the number expands it inline.
 */
export const Sidenote: React.FC<{ n: number; children: React.ReactNode }> = ({ n, children }) => {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);

  return (
    <>
      <button
        type="button"
        className={`post-sn-ref${open ? ' is-open' : ''}${hovered ? ' is-hot' : ''}`}
        aria-expanded={open}
        aria-controls={id}
        aria-label={`Sidenote ${n}`}
        onClick={() => setOpen(v => !v)}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {n}
      </button>
      <span
        id={id}
        role="note"
        className={`post-sidenote${open ? ' is-open' : ''}${hovered ? ' is-hot' : ''}`}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <span className="post-sn-num">{n}.</span> {children}
      </span>
    </>
  );
};

export default Article;
