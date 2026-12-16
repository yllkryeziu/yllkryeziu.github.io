import React, { useState } from 'react';
import type { Reference } from './Article';

function shortHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function makeCite(refs: Reference[]) {
  return function Cite({ ids }: { ids: number[] }) {
    const [active, setActive] = useState<number | null>(null);
    const items = ids
      .map(id => refs.find(r => r.n === id))
      .filter((r): r is Reference => r !== undefined);

    return (
      <span
        className="post-cite-wrap"
        onMouseLeave={() => setActive(null)}
        onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setActive(null);
          }
        }}
      >
        <span className="post-cite">
          [
          {ids.map((id, i) => {
            const ref = refs.find(r => r.n === id);
            return (
              <React.Fragment key={id}>
                {i > 0 && ', '}
                <a
                  href={ref?.url ?? `#ref-${id}`}
                  target={ref?.url.startsWith('http') ? '_blank' : undefined}
                  rel={ref?.url.startsWith('http') ? 'noopener noreferrer' : undefined}
                  onMouseEnter={() => setActive(id)}
                  onFocus={() => setActive(id)}
                >
                  {id}
                </a>
              </React.Fragment>
            );
          })}
          ]
        </span>
        {active !== null && items.length > 0 && (
          <span className="post-cite-card" role="tooltip">
            {items.map(ref => (
              <span key={ref.n} className={`post-cite-item${ref.n === active ? ' on' : ''}`}>
                <span className="post-cite-idx">[{ref.n}]</span>
                <span>
                  {ref.text}{' '}
                  <a
                    href={ref.url}
                    target={ref.url.startsWith('http') ? '_blank' : undefined}
                    rel={ref.url.startsWith('http') ? 'noopener noreferrer' : undefined}
                  >
                    {shortHost(ref.url)} ↗
                  </a>
                </span>
              </span>
            ))}
          </span>
        )}
      </span>
    );
  };
}

interface ReferencesProps {
  refs: Reference[];
  bibtex: string;
}

const References: React.FC<ReferencesProps> = ({ refs, bibtex }) => {
  const [copied, setCopied] = useState(false);

  const copyBibtex = () => {
    void navigator.clipboard?.writeText(bibtex.trim()).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  };

  return (
    <div className="post-refs">
      <h2 id="references" style={{ margin: '0 0 1rem' }}>References</h2>
      <ol>
        {refs.map(ref => (
          <li key={ref.n} id={`ref-${ref.n}`}>
            <span className="n">[{ref.n}]</span>
            <span>
              {ref.text}{' '}
              <a
                href={ref.url}
                target={ref.url.startsWith('http') ? '_blank' : undefined}
                rel={ref.url.startsWith('http') ? 'noopener noreferrer' : undefined}
              >
                ↗
              </a>
            </span>
          </li>
        ))}
      </ol>
      <div className="post-cite-head">
        <h3>Cite this post</h3>
        <button type="button" className="post-copy-btn" onClick={copyBibtex}>
          {copied ? 'Copied' : 'Copy BibTeX'}
        </button>
      </div>
      <div className="post-bibtex">{bibtex.trim()}</div>
    </div>
  );
};

export default References;
