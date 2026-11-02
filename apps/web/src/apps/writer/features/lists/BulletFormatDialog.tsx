import { useId, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Field, Section, Select } from '@/components/office/DialogFields';

import { listKind, selectionList } from '../../shared/editor/lists';
import { activeEditor, useWriter } from '../../shared/editor/store';
import { bulletLevels } from '../../shared/model/numbering';
import type { NumLevel } from '../../shared/model/types';

import styles from './FormatDialog.module.css';
import { ALIGNMENTS, BULLET_SYMBOLS, bulletLevel, charCode, codeChar } from './formats';
import { FormatPreview } from './FormatPreview';
import { choiceCommand, currentFirst, firstOf } from './library';

/**
 * Home ▸ Paragraph ▸ Bullets ▸ Define New Bullet: a bullet from the
 * symbols, or any character by its code, and its alignment. OK bullets the
 * selection with it, and Document Bullets offers it from then on.
 */
export function BulletFormatDialog({ onClose }: { onClose: () => void }) {
  const id = useId();
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const [base] = useState(() => {
    const first = currentFirst(selectionList(editor));
    return first && listKind(first) === 'bullet' ? first : firstOf(bulletLevels());
  });
  const [bullet, setBullet] = useState(base.text);
  const [code, setCode] = useState(() => charCode(base.text));
  const [align, setAlign] = useState(base.align);
  const level = bulletLevel(base, bullet, align);

  const pick = (symbol: string) => {
    setBullet(symbol);
    setCode(charCode(symbol));
  };

  return (
    <Dialog
      title="Define New Bullet"
      width={360}
      onCancel={onClose}
      onOk={() => {
        run(choiceCommand(level));
        onClose();
      }}
    >
      <Section title="Bullet character">
        <div className={styles.symbols} role="group" aria-label="Symbols">
          {BULLET_SYMBOLS.map((symbol) => (
            <button
              key={symbol}
              type="button"
              className={styles.symbol}
              aria-label={`U+${charCode(symbol)}`}
              aria-pressed={symbol === bullet}
              onClick={() => pick(symbol)}
            >
              {symbol}
            </button>
          ))}
        </div>
        <div className={styles.row}>
          <Field label="Character code:" htmlFor={id}>
            <input
              id={id}
              className={styles.code}
              value={code}
              spellCheck={false}
              onChange={(event) => {
                setCode(event.target.value);
                const typed = codeChar(event.target.value);
                if (typed) setBullet(typed);
              }}
              onBlur={() => setCode(charCode(bullet))}
            />
          </Field>
          <Select
            label="Alignment:"
            value={align}
            options={ALIGNMENTS}
            onChange={(next) => setAlign(next as NumLevel['align'])}
          />
        </div>
      </Section>
      <Section title="Preview">
        <FormatPreview level={level} />
      </Section>
    </Dialog>
  );
}
