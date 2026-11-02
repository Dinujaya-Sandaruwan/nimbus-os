import { useState } from 'react';

import { Radio, Section } from '@/components/office/DialogFields';
import { SpinField } from '@/components/office/SpinField';

import { defaultUnit, formatLength, parseLength } from '../../shared/model/units';

import styles from './TableDialogs.module.css';
import type { TableFit } from './insertTable';

/** The widest fixed column Word takes: 22 inches. */
const MAX_WIDTH = 1584;

/** Word's table-making dialogs' AutoFit behavior: fixed columns, or fitted to contents or window. */
export function FitSection({ fit, onFit }: { fit: TableFit; onFit: (fit: TableFit) => void }) {
  const [unit] = useState(() => defaultUnit());
  const fixed = fit.kind === 'fixed' ? fit : null;
  return (
    <Section title="AutoFit behavior">
      <div className={styles.fixed}>
        <Radio
          label="Fixed column width:"
          name="fit"
          checked={!!fixed}
          onChange={() => onFit({ kind: 'fixed', width: null })}
        />
        <SpinField
          label="Column width:"
          value={fixed ? (fixed.width ?? 0) : undefined}
          format={(pt) => (pt ? formatLength(pt, unit) : 'Auto')}
          parse={(text) => (/^\s*auto\s*$/i.test(text) ? 0 : parseLength(text, unit))}
          step={unit === 'in' ? 7.2 : 72 / 25.4}
          min={0}
          max={MAX_WIDTH}
          disabled={!fixed}
          onChange={(width) => onFit({ kind: 'fixed', width: width || null })}
        />
      </div>
      <Radio
        label="AutoFit to contents"
        name="fit"
        checked={fit.kind === 'contents'}
        onChange={() => onFit({ kind: 'contents' })}
      />
      <Radio
        label="AutoFit to window"
        name="fit"
        checked={fit.kind === 'window'}
        onChange={() => onFit({ kind: 'window' })}
      />
    </Section>
  );
}
