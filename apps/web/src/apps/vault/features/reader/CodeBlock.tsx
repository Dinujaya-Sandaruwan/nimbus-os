import { Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { useNearScreen } from '@/hooks/useNearScreen';

import { useHighlight } from '../../shared/highlight/useHighlight';

import { useReaderEnv } from './env';
import styles from './Reader.module.css';

const COPIED_MS = 1400;

interface CodeBlockProps {
  language: string;
  text: string;
  line: number;
}

/** Plain text first, colours once near the screen; they can't move anything when they land. */
export function CodeBlock({ language, text, line }: CodeBlockProps) {
  const { scroller } = useReaderEnv();
  const [ref, near] = useNearScreen(scroller, '600px');
  // A preview outside the reader has no scroller to watch, and is on screen anyway.
  const segments = useHighlight(text, language, near || !scroller);

  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = () => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), COPIED_MS);
    });
  };

  return (
    <div ref={ref} data-line={line} className={styles.code}>
      <div className={styles.codeBar}>
        <span>{language}</span>
        <span className={styles.codeActions}>
          {copied && <span role="status">Copied</span>}
          <button type="button" className={styles.copy} onClick={copy} aria-label="Copy code">
            {copied ? <Check size={13} /> : <Copy size={13} />}
          </button>
        </span>
      </div>
      <pre>
        <code>
          {segments
            ? segments.map((segment, index) =>
                segment.className ? (
                  <span key={index} className={segment.className}>
                    {segment.text}
                  </span>
                ) : (
                  segment.text
                ),
              )
            : text}
        </code>
      </pre>
    </div>
  );
}
