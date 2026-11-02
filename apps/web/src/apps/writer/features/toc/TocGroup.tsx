import { FilePlus2, ListTree, RefreshCw } from 'lucide-react';
import type { Command } from 'prosemirror-state';
import type { MouseEvent } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';

import { paragraphPara } from '../../shared/editor/paragraph';
import { activeEditor, openDialog, useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';

import { afterLayout } from './afterLayout';
import styles from './Toc.module.css';
import {
  insertToc,
  isManual,
  removeToc,
  TOC_DIALOG,
  TOC_PRESETS,
  tocsIn,
  UPDATE_TOC_DIALOG,
  updateToc,
  type TocPreset,
} from './toc';

const keep = (event: MouseEvent) => event.preventDefault();

/** A gallery table drawn small: its title, and entries at three levels. */
function TocSample({ preset }: { preset: TocPreset }) {
  return (
    <span className={styles.sample} aria-hidden>
      <span className={styles.sampleTitle}>{preset.title}</span>
      {(preset.manual
        ? [
            'Type chapter title (level 1)',
            'Type chapter title (level 2)',
            'Type chapter title (level 3)',
          ]
        : ['Heading 1', 'Heading 2', 'Heading 3']
      ).map((text, index) => (
        <span key={text} className={styles.sampleEntry} style={{ paddingLeft: index * 10 }}>
          <span>{text}</span>
          <span className={styles.leader} />
          <span>{index + 1}</span>
        </span>
      ))}
    </span>
  );
}

/**
 * References ▸ Table of Contents: put in a table of contents, set which
 * paragraphs it lists, and bring it up to date. `setLevel` makes the
 * selection a heading at a level, or body text at 0, as the styles
 * feature applies styles.
 */
export function TocGroup({ setLevel }: { setLevel: (level: number) => Command }) {
  const run = useWriter((state) => state.runBody);
  const runHere = useWriter((state) => state.run);
  const inStory = useWriter((state) => state.story !== null);
  const hasToc = useWriter((state) => tocsIn(state.editor.doc).length > 0);
  const updatable = useWriter((state) =>
    tocsIn(state.editor.doc).some(({ node }) => !isManual(node)),
  );
  const level = useWriter((state) => {
    const editor = activeEditor(state);
    const para = paragraphPara(docAttrs(editor.doc).styles, editor.selection.$from.parent);
    return para.outlineLevel !== undefined && para.outlineLevel < 9 ? para.outlineLevel + 1 : 0;
  });

  const insert = (preset: TocPreset) => {
    if (!run(insertToc(preset)) || preset.manual) return;
    afterLayout(() => run(updateToc(true), false));
  };

  return (
    <RibbonGroup label="Table of Contents">
      <RibbonButton
        label="Table of Contents"
        size="large"
        icon={<ListTree size={26} />}
        disabled={inStory}
        tip="Provide an overview of your document by adding a table of contents. Entries come from the headings in your document."
        panel={(close) => (
          <div className={styles.gallery}>
            <div className={styles.heading}>Built-In</div>
            {TOC_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                className={styles.choice}
                aria-label={preset.name}
                onMouseDown={keep}
                onClick={() => {
                  close();
                  insert(preset);
                }}
              >
                <span className={styles.choiceName}>{preset.name}</span>
                <TocSample preset={preset} />
              </button>
            ))}
            <div className={styles.separator} />
            <button
              type="button"
              className={styles.command}
              onMouseDown={keep}
              onClick={() => {
                close();
                run(openDialog(TOC_DIALOG), false);
              }}
            >
              Custom Table of Contents…
            </button>
            <button
              type="button"
              className={styles.command}
              disabled={!hasToc}
              onMouseDown={keep}
              onClick={() => {
                close();
                run(removeToc);
              }}
            >
              Remove Table of Contents
            </button>
          </div>
        )}
      />
      <Rows>
        <Row>
          <RibbonButton
            label="Add Text"
            showLabel
            icon={<FilePlus2 size={16} />}
            tip="Include the current paragraph as an entry in the table of contents."
            menu={() => [
              {
                label: 'Do Not Show in Table of Contents',
                checked: level === 0,
                onSelect: () => runHere(setLevel(0)),
              },
              ...[1, 2, 3].map((each) => ({
                label: `Level ${each}`,
                checked: level === each,
                onSelect: () => runHere(setLevel(each)),
              })),
            ]}
          />
        </Row>
        <Row>
          <RibbonButton
            label="Update Table"
            showLabel
            icon={<RefreshCw size={16} />}
            disabled={inStory || !updatable}
            tip="Update the table of contents so that all the entries refer to the correct page numbers."
            onClick={() => run(openDialog(UPDATE_TOC_DIALOG), false)}
          />
        </Row>
      </Rows>
    </RibbonGroup>
  );
}
