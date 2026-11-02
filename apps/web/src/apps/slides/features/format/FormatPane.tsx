/** Everything about how the selected thing looks, in a pane at the window's side. */
import { Check, ColorField, Field, Section, Select } from '@/components/office/DialogFields';
import { SpinField } from '@/components/office/SpinField';
import { TaskPane } from '@/components/office/TaskPane';
import { useWindow } from '@/shell/window/WindowContext';

import { withBox } from '../../shared/model/tree';
import type { Fill, LineStyle } from '../../shared/model/types';
import { usePalette, useSelected } from '../../shared/store/hooks';
import { useSlidesApi } from '../../shared/store/store';
import { firstShape, patchBody, patchLine, setFill, setShadow } from '../../shared/store/style';
import { FillEditor } from '../../shared/ui/FillEditor';

import styles from './FormatPane.module.css';
import { ARROWS, DASHES } from './looks';
import { formatInches, parseInches } from './SizeSpins';

const number = (text: string) => {
  const value = Number.parseFloat(text);
  return Number.isFinite(value) ? value : null;
};

const SOFT_SHADOW = { blur: 8, dist: 4, dir: 90, color: '#000000', alpha: 0.3 };

export function FormatPane({ onClose }: { onClose: () => void }) {
  const store = useSlidesApi();
  const palette = usePalette();
  const selected = useSelected();
  const appWindow = useWindow();
  const [first] = selected;
  const shape = firstShape(selected);
  const picture = first?.kind === 'picture' ? first : null;
  const lined = shape ?? picture;
  const line: LineStyle | undefined = lined?.line;
  const lineColor = line?.fill?.type === 'solid' ? line.fill.color : 'none';
  const body = shape?.text?.body;
  const shadowed = shape ?? picture;
  const shadow = shadowed?.shadow;
  const isLine = shape?.connector === true;

  const update = (patch: { x?: number; y?: number; w?: number; h?: number; rot?: number }) => {
    if (!first) return;
    store.getState().updateElements(
      [first.id],
      (element) => {
        const boxed = withBox(element, {
          x: patch.x ?? element.x,
          y: patch.y ?? element.y,
          w: patch.w ?? element.w,
          h: patch.h ?? element.h,
        });
        return patch.rot === undefined ? boxed : { ...boxed, rot: patch.rot };
      },
      'Size and Position',
      'format-box',
    );
  };

  return (
    <TaskPane title="Format" onClose={onClose}>
      {!first && <p className={styles.empty}>Select something on the slide to format it.</p>}
      <div className={styles.pane}>
        {shape && !isLine && (
          <Section title="Fill">
            <FillEditor
              fill={shape.fill}
              windowId={appWindow.id}
              onChange={(fill: Fill) => setFill(store, fill, 'format-fill')}
            />
          </Section>
        )}
        {lined && (
          <Section title="Line">
            <ColorField
              label="Color"
              value={lineColor}
              theme={palette}
              none={{ label: 'No Line', value: 'none' }}
              onChange={(color) =>
                patchLine(
                  store,
                  { fill: color === 'none' ? { type: 'none' } : { type: 'solid', color } },
                  'format-line',
                )
              }
            />
            <SpinField
              label="Width"
              value={line?.width ?? 1}
              format={(value) => `${value} pt`}
              parse={number}
              step={0.25}
              min={0}
              max={100}
              onChange={(width) => patchLine(store, { width }, 'format-line')}
            />
            <Select
              label="Dash"
              value={line?.dash ?? 'solid'}
              options={DASHES.map(([value, label]) => [value, label])}
              onChange={(value) =>
                patchLine(store, { dash: value as NonNullable<LineStyle['dash']> }, 'format-line')
              }
            />
            {isLine && (
              <>
                <Select
                  label="Start arrow"
                  value={line?.head ?? 'none'}
                  options={ARROWS.map(([value, label]) => [value, label])}
                  onChange={(value) =>
                    patchLine(
                      store,
                      { head: value as NonNullable<LineStyle['head']> },
                      'format-line',
                    )
                  }
                />
                <Select
                  label="End arrow"
                  value={line?.tail ?? 'none'}
                  options={ARROWS.map(([value, label]) => [value, label])}
                  onChange={(value) =>
                    patchLine(
                      store,
                      { tail: value as NonNullable<LineStyle['tail']> },
                      'format-line',
                    )
                  }
                />
              </>
            )}
          </Section>
        )}
        {shadowed && (
          <Section title="Shadow">
            <Check
              label="Shadow"
              checked={!!shadow}
              onChange={(checked) => setShadow(store, checked ? SOFT_SHADOW : undefined)}
            />
            {shadow && (
              <>
                <ColorField
                  label="Color"
                  value={shadow.color}
                  theme={palette}
                  none={{ label: 'Black', value: '#000000', swatch: '#000000' }}
                  onChange={(color) => setShadow(store, { ...shadow, color }, 'format-shadow')}
                />
                <SpinField
                  label="Transparency"
                  value={Math.round((1 - shadow.alpha) * 100)}
                  format={(value) => `${value}%`}
                  parse={number}
                  step={5}
                  min={0}
                  max={100}
                  onChange={(value) =>
                    setShadow(store, { ...shadow, alpha: 1 - value / 100 }, 'format-shadow')
                  }
                />
                <SpinField
                  label="Blur"
                  value={shadow.blur}
                  format={(value) => `${value} pt`}
                  parse={number}
                  step={1}
                  min={0}
                  max={100}
                  onChange={(blur) => setShadow(store, { ...shadow, blur }, 'format-shadow')}
                />
                <SpinField
                  label="Distance"
                  value={shadow.dist}
                  format={(value) => `${value} pt`}
                  parse={number}
                  step={1}
                  min={0}
                  max={100}
                  onChange={(dist) => setShadow(store, { ...shadow, dist }, 'format-shadow')}
                />
                <SpinField
                  label="Angle"
                  value={shadow.dir}
                  format={(value) => `${value}°`}
                  parse={number}
                  step={15}
                  min={0}
                  max={359}
                  onChange={(dir) => setShadow(store, { ...shadow, dir }, 'format-shadow')}
                />
              </>
            )}
          </Section>
        )}
        {first && (
          <Section title="Size and Position">
            <SpinField
              label="Height"
              value={first.h}
              format={formatInches}
              parse={parseInches}
              step={7.2}
              min={0}
              max={3000}
              onChange={(h) => update({ h })}
            />
            <SpinField
              label="Width"
              value={first.w}
              format={formatInches}
              parse={parseInches}
              step={7.2}
              min={0}
              max={3000}
              onChange={(w) => update({ w })}
            />
            <SpinField
              label="Rotation"
              value={first.rot ?? 0}
              format={(value) => `${value}°`}
              parse={number}
              step={15}
              min={-360}
              max={360}
              onChange={(rot) => update({ rot })}
            />
            <SpinField
              label="Horizontal"
              value={first.x}
              format={formatInches}
              parse={parseInches}
              step={7.2}
              min={-3000}
              max={3000}
              onChange={(x) => update({ x })}
            />
            <SpinField
              label="Vertical"
              value={first.y}
              format={formatInches}
              parse={parseInches}
              step={7.2}
              min={-3000}
              max={3000}
              onChange={(y) => update({ y })}
            />
          </Section>
        )}
        {shape && !isLine && (
          <Section title="Text Box">
            <Select
              label="Vertical alignment"
              value={body?.anchor ?? 't'}
              options={[
                ['t', 'Top'],
                ['ctr', 'Middle'],
                ['b', 'Bottom'],
              ]}
              onChange={(value) =>
                patchBody(store, { anchor: value as 't' | 'ctr' | 'b' }, 'Text Box')
              }
            />
            <Select
              label="Autofit"
              value={body?.autofit ?? 'none'}
              options={[
                ['none', 'Do not autofit'],
                ['shrink', 'Shrink text on overflow'],
                ['resize', 'Resize shape to fit text'],
              ]}
              onChange={(value) =>
                patchBody(store, { autofit: value as 'none' | 'shrink' | 'resize' }, 'Text Box')
              }
            />
            <Check
              label="Wrap text in shape"
              checked={body?.wrap !== false}
              onChange={(wrap) => patchBody(store, { wrap }, 'Text Box')}
            />
            {(['l', 'r', 't', 'b'] as const).map((side) => {
              const names = { l: 'Left', r: 'Right', t: 'Top', b: 'Bottom' };
              const insets = body?.insets ?? { l: 7.2, r: 7.2, t: 3.6, b: 3.6 };
              return (
                <SpinField
                  key={side}
                  label={`${names[side]} margin`}
                  value={insets[side]}
                  format={formatInches}
                  parse={parseInches}
                  step={3.6}
                  min={0}
                  max={500}
                  onChange={(value) =>
                    patchBody(store, { insets: { ...insets, [side]: value } }, 'Text Box')
                  }
                />
              );
            })}
          </Section>
        )}
        {first && (
          <Section title="Alt Text">
            <Field label="Description" htmlFor="slides-alt-text">
              <textarea
                id="slides-alt-text"
                className={styles.alt}
                rows={3}
                value={first.descr ?? ''}
                onChange={(event) => {
                  const descr = event.target.value;
                  store
                    .getState()
                    .updateElements(
                      [first.id],
                      (element) => ({ ...element, descr }),
                      'Alt Text',
                      'alt-text',
                    );
                }}
              />
            </Field>
          </Section>
        )}
      </div>
    </TaskPane>
  );
}
