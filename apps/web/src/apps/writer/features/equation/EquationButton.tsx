import { Pi } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { activeEditor, useWriter } from '../../shared/editor/store';
import { mathMarkup } from '../../shared/model/math';

import styles from './Equation.module.css';
import { BUILT_IN_EQUATIONS, insertBuiltInEquation, insertEquation } from './equations';

/**
 * Insert ▸ Symbols ▸ Equation: a new equation on a click, or one of Word's
 * built-in ones from the gallery under the arrow.
 */
export function EquationButton({ size = 'large' }: { size?: 'large' | 'small' }) {
  const run = useWriter((state) => state.run);
  const editor = useWriter(activeEditor);
  return (
    <RibbonButton
      label="Equation"
      icon={<Pi size={size === 'large' ? 26 : 16} />}
      size={size}
      split
      keys="Alt-="
      tip="Add common mathematical equations to your document, or build your own."
      disabled={!insertEquation()(editor)}
      onClick={() => run(insertEquation())}
      panel={(close) => (
        <div className={styles.gallery}>
          <div className={styles.heading}>Built-In</div>
          <div className={styles.list}>
            {BUILT_IN_EQUATIONS.map(({ name, latex }) => (
              <button
                key={name}
                type="button"
                className={styles.item}
                aria-label={name}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  close();
                  run(insertBuiltInEquation(latex));
                }}
              >
                <span className={styles.name}>{name}</span>
                <span
                  className={styles.math}
                  dangerouslySetInnerHTML={{ __html: mathMarkup(latex, true) }}
                />
              </button>
            ))}
          </div>
          <div className={styles.separator} />
          <button
            type="button"
            className={styles.command}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              close();
              run(insertEquation());
            }}
          >
            <Pi size={14} />
            Insert New Equation
          </button>
        </div>
      )}
    />
  );
}
