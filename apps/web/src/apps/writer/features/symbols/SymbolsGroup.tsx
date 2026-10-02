import { Omega } from 'lucide-react';
import type { ReactNode } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup } from '@/components/office/RibbonGroup';

import { activeEditor, openDialog, useWriter } from '../../shared/editor/store';

import { useRecentSymbols } from './recent';
import { SYMBOL_DIALOG } from './SymbolDialog';
import styles from './SymbolsGroup.module.css';
import { hexCode, insertSymbol } from './symbols';

/**
 * Insert ▸ Symbols: the symbols used most recently, or any in More Symbols,
 * after the Equation button the app puts in.
 */
export function SymbolsGroup({ equation }: { equation?: ReactNode }) {
  const run = useWriter((state) => state.run);
  const editor = useWriter(activeEditor);
  const recent = useRecentSymbols((state) => state.symbols);
  const used = useRecentSymbols((state) => state.used);
  return (
    <RibbonGroup label="Symbols">
      {equation}
      <RibbonButton
        label="Symbol"
        icon={<Omega size={26} />}
        size="large"
        tip="Add symbols that aren't on your keyboard, such as copyright, trademark and currency signs."
        disabled={!insertSymbol('Ω')(editor)}
        panel={(close) => (
          <div className={styles.panel}>
            <div className={styles.grid}>
              {recent.map((symbol) => (
                <button
                  key={symbol}
                  type="button"
                  className={styles.symbol}
                  title={`U+${hexCode(symbol.codePointAt(0) ?? 0)}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    close();
                    run(insertSymbol(symbol));
                    used(symbol);
                  }}
                >
                  {symbol}
                </button>
              ))}
            </div>
            <div className={styles.separator} />
            <button
              type="button"
              className={styles.more}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                close();
                run(openDialog(SYMBOL_DIALOG), false);
              }}
            >
              <Omega size={14} />
              More Symbols…
            </button>
          </div>
        )}
      />
    </RibbonGroup>
  );
}
