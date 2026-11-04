import { createElement, type MouseEvent, type ReactNode } from 'react';

import { openLinkInApp } from '@/system/open';

import {
  plainText,
  type HtmlInlineTag,
  type Inline,
  type NoteRef,
} from '../../shared/markdown/inline';
import { usePreviewHover } from '../../shared/preview';
import { usePending } from '../../shared/ui/usePending';

import { Embed } from './Embed';
import { InlineMath } from './MathView';
import { useReaderEnv } from './env';
import { ZoomableImage } from './Lightbox';
import { flashBlock } from './scroll';
import { VaultImage } from './VaultImage';
import styles from './Reader.module.css';

const HTML_LOOK: Partial<Record<HtmlInlineTag, string>> = {
  code: styles.inlineCode,
  kbd: styles.kbd,
  mark: styles.mark,
};

export function Inlines({ nodes }: { nodes: Inline[] }) {
  return (
    <>
      {nodes.map((node, index) => (
        <InlineNode key={index} node={node} />
      ))}
    </>
  );
}

function refLabel(ref: NoteRef): string {
  if (ref.alias) return ref.alias;
  const place = ref.heading ?? (ref.block ? `^${ref.block}` : null);
  if (!ref.target) return place ?? '';
  return place ? `${ref.target} › ${place}` : ref.target;
}

/** A link to another note, which pulses while following it does slow work. */
export function NoteLink({ noteRef, children }: { noteRef: NoteRef; children?: ReactNode }) {
  const env = useReaderEnv();
  const { pending, run } = usePending();
  const to = env.resolve(noteRef.target);
  const missing = env.listed && !to;
  const hover = usePreviewHover(to, { heading: noteRef.heading, block: noteRef.block });
  const click = (event: MouseEvent) => {
    event.preventDefault();
    const newTab = event.metaKey || event.ctrlKey;
    run(() =>
      env.nav.follow(noteRef.target, env.rel, {
        newTab,
        heading: noteRef.heading ?? undefined,
        block: noteRef.block ?? undefined,
      }),
    );
  };
  return (
    <a
      href={`#${encodeURIComponent(noteRef.target)}`}
      className={[styles.wikilink, missing && styles.unresolved, pending && styles.linkPending]
        .filter(Boolean)
        .join(' ')}
      // The preview says where a link goes, and a tooltip would land on top of it.
      title={missing ? `Create “${noteRef.target}”` : undefined}
      aria-busy={pending}
      onClick={click}
      {...hover}
    >
      {children ?? refLabel(noteRef)}
    </a>
  );
}

function InlineNode({ node }: { node: Inline }) {
  const env = useReaderEnv();
  switch (node.type) {
    case 'text':
      return <>{node.text}</>;
    case 'strong':
      return (
        <strong>
          <Inlines nodes={node.children} />
        </strong>
      );
    case 'em':
      return (
        <em>
          <Inlines nodes={node.children} />
        </em>
      );
    case 'strike':
      return (
        <s>
          <Inlines nodes={node.children} />
        </s>
      );
    case 'mark':
      return (
        <mark className={styles.mark}>
          <Inlines nodes={node.children} />
        </mark>
      );
    case 'code':
      return <code className={styles.inlineCode}>{node.text}</code>;
    case 'math':
      return <InlineMath text={node.text} />;
    case 'link':
      return (
        <a
          className={styles.external}
          href={node.href}
          target="_blank"
          rel="noreferrer noopener"
          title={`${node.href}\n⌘ or Ctrl-click for a browser tab, if the page stays blank here`}
          onClick={openLinkInApp}
        >
          <Inlines nodes={node.children} />
        </a>
      );
    case 'notelink':
      return (
        <NoteLink noteRef={node.ref}>
          <Inlines nodes={node.children} />
        </NoteLink>
      );
    case 'image':
      return /^https?:/i.test(node.src) ? (
        <ExternalImage node={node} />
      ) : (
        <LocalImage node={node} />
      );
    case 'wikilink':
      return <NoteLink noteRef={node.ref} />;
    case 'embed':
      return <Embed noteRef={node.ref} />;
    case 'tag':
      return (
        <button
          type="button"
          className={styles.tag}
          onClick={() => env.nav.search(`tag:${node.tag}`)}
        >
          #{node.tag}
        </button>
      );
    case 'footnote': {
      const number = env.footnotes.get(node.id);
      return (
        <sup className={styles.footnoteRef}>
          <a
            href={`#fn-${node.id}`}
            onClick={(event) => {
              event.preventDefault();
              const footnote = event.currentTarget
                .closest('[data-note-page]')
                ?.querySelector(`[data-footnote="${CSS.escape(node.id)}"]`);
              if (!footnote) return;
              footnote.scrollIntoView({ block: 'center' });
              flashBlock(footnote);
            }}
          >
            {number ?? node.id}
          </a>
        </sup>
      );
    }
    case 'inlineFootnote':
      return (
        <sup className={styles.footnoteRef} title={plainText(node.children)}>
          *
        </sup>
      );
    case 'htmlInline':
      return createElement(
        node.tag,
        {
          style: node.style,
          title: node.title,
          className: HTML_LOOK[node.tag],
        },
        <Inlines nodes={node.children} />,
      );
    case 'break':
      return <br />;
  }
}

type ImageNode = Extract<Inline, { type: 'image' }>;

function ExternalImage({ node }: { node: ImageNode }) {
  return (
    <ZoomableImage
      src={node.src}
      alt={node.alt}
      width={node.width ?? undefined}
      height={node.height ?? undefined}
      loading="lazy"
      referrerPolicy="no-referrer"
    />
  );
}

function LocalImage({ node }: { node: ImageNode }) {
  const env = useReaderEnv();
  let path = node.src;
  try {
    path = decodeURIComponent(node.src);
  } catch {
    // Taken as written.
  }
  const to = env.resolve(path);
  if (!to) return <span className={styles.missingEmbed}>{node.alt || path} not found</span>;
  return <VaultImage rel={to} alt={node.alt} width={node.width} height={node.height} />;
}
