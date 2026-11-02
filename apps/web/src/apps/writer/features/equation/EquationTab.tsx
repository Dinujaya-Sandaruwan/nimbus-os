import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup } from '@/components/office/RibbonGroup';

import { mathMarkup } from '../../shared/model/math';

import { EquationButton } from './EquationButton';
import styles from './EquationTab.module.css';
import { typeInEquation } from './equationView';
import { STRUCTURES, type Structure } from './structures';
import { SymbolGallery } from './SymbolGallery';

/** Math drawn from LaTeX, for the ribbon's icons and the structures' tiles. */
function Drawn({ latex, className }: { latex: string; className?: string }) {
  return <span className={className} dangerouslySetInnerHTML={{ __html: mathMarkup(latex) }} />;
}

function StructureButton({ structure }: { structure: Structure }) {
  return (
    <RibbonButton
      label={structure.name}
      size="large"
      icon={<Drawn latex={structure.icon} className={styles.icon} />}
      tip={structure.tip}
      panel={(close) => (
        <div className={styles.structures}>
          {structure.sections.map(({ heading, templates }) => (
            <section key={heading}>
              <div className={styles.heading}>{heading}</div>
              <div className={styles.templates}>
                {templates.map(({ label, latex }) => (
                  <button
                    key={latex}
                    type="button"
                    className={styles.template}
                    aria-label={label}
                    title={label}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      close();
                      typeInEquation(latex);
                    }}
                  >
                    <Drawn latex={latex} className={styles.tile} />
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    />
  );
}

/**
 * Equation, the tab Word shows while an equation is selected: a new
 * equation, symbols to type into this one and structures to build it from.
 */
export function EquationTab() {
  return (
    <>
      <RibbonGroup label="Tools">
        <EquationButton />
      </RibbonGroup>
      <RibbonGroup label="Symbols">
        <SymbolGallery />
      </RibbonGroup>
      <RibbonGroup label="Structures">
        {STRUCTURES.map((structure) => (
          <StructureButton key={structure.name} structure={structure} />
        ))}
      </RibbonGroup>
    </>
  );
}
