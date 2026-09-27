/**
 * Layer › Layer Style: the layer's blending options and effects, listed
 * on the left with switches and edited on the right, previewed on the
 * canvas as they change.
 */
import { useEffect, useState } from 'react';

import { BLEND_MODE_GROUPS, type BlendMode } from '../../engine/blend';
import { findLayer, updateLayer, type Layer } from '../../engine/document';
import {
  defaultEffect,
  EFFECT_NAMES,
  EFFECT_ORDER,
  type EffectKey,
  type LayerEffects,
} from '../../engine/effects';
import type { ToolApi } from '../../tools/types';
import { Dialog } from './Dialog';
import { EffectEditor } from './effect-editors';
import { ChoiceField, NumberField, Section } from './fields';
import styles from './LayerStyle.module.css';

const MODES = BLEND_MODE_GROUPS.flat().map(({ mode, label }) => ({ value: mode, label }));

/** Redraws the preview at most this often while a slider moves. */
const DELAY = 30;

interface Style {
  blendMode: BlendMode;
  opacity: number;
  fillOpacity: number;
  effects: LayerEffects;
}

const styleOf = (layer: Layer): Style => ({
  blendMode: layer.blendMode,
  opacity: layer.opacity,
  fillOpacity: layer.fillOpacity,
  effects: layer.effects,
});

export function LayerStyleDialog({
  api,
  layerId,
  onClose,
}: {
  api: ToolApi;
  layerId: string;
  onClose: () => void;
}) {
  const [original] = useState(() => {
    const { doc } = api.store.getState();
    return findLayer(doc.layers, layerId);
  });
  const [style, setStyle] = useState<Style | null>(() => (original ? styleOf(original) : null));
  const [page, setPage] = useState<EffectKey | 'blending'>(() => {
    const first = original ? EFFECT_ORDER.find((key) => original.effects[key]?.enabled) : undefined;
    return first ?? 'blending';
  });

  const styled = (next: Style) => {
    const { doc } = api.store.getState();
    return { ...doc, layers: updateLayer(doc.layers, layerId, (l) => ({ ...l, ...next })) };
  };

  useEffect(() => {
    if (!style) return;
    const handle = window.setTimeout(() => {
      api.store.getState().showPreview({ override: null, doc: styled(style), rect: null });
    }, DELAY);
    return () => window.clearTimeout(handle);
    // `styled` reads the store and is recreated each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, style]);

  useEffect(() => {
    if (!style) onClose();
  }, [style, onClose]);
  if (!style) return null;

  const setEffect = <K extends EffectKey>(key: K, value: LayerEffects[K]) =>
    setStyle({ ...style, effects: { ...style.effects, [key]: value } });

  const toggle = (key: EffectKey, on: boolean) => {
    const current = style.effects[key] ?? defaultEffect(key);
    setEffect(key, { ...current, enabled: on });
    if (on) setPage(key);
  };

  const effect = page === 'blending' ? null : (style.effects[page] ?? defaultEffect(page));

  return (
    <Dialog
      title="Layer Style"
      width={600}
      onOk={() => {
        const state = api.store.getState();
        state.commit('Layer Style', styled(style));
        onClose();
      }}
      onCancel={() => {
        api.store.getState().clearPreview();
        onClose();
      }}
    >
      <div className={styles.layout}>
        <nav className={styles.list} aria-label="Styles">
          <button
            type="button"
            className={styles.item}
            data-active={page === 'blending' || undefined}
            onClick={() => setPage('blending')}
          >
            Blending Options
          </button>
          {EFFECT_ORDER.map((key) => (
            <div key={key} className={styles.item} data-active={page === key || undefined}>
              <input
                type="checkbox"
                aria-label={EFFECT_NAMES[key]}
                checked={style.effects[key]?.enabled ?? false}
                onChange={(event) => toggle(key, event.target.checked)}
              />
              <button type="button" className={styles.itemLabel} onClick={() => setPage(key)}>
                {EFFECT_NAMES[key]}
              </button>
            </div>
          ))}
        </nav>
        <div className={styles.page}>
          {page === 'blending' ? (
            <Section title="General Blending">
              <ChoiceField
                label="Blend Mode"
                value={style.blendMode}
                options={MODES}
                onChange={(blendMode) => setStyle({ ...style, blendMode })}
              />
              <NumberField
                label="Opacity"
                value={Math.round(style.opacity * 100)}
                min={0}
                max={100}
                unit="%"
                onChange={(v) => setStyle({ ...style, opacity: v / 100 })}
              />
              <NumberField
                label="Fill Opacity"
                value={Math.round(style.fillOpacity * 100)}
                min={0}
                max={100}
                unit="%"
                onChange={(v) => setStyle({ ...style, fillOpacity: v / 100 })}
              />
            </Section>
          ) : (
            effect && (
              <>
                <div className={styles.heading}>{EFFECT_NAMES[page]}</div>
                <EffectEditor
                  effect={page}
                  value={effect}
                  // Editing an effect turns it on, as in Photoshop.
                  onChange={(next) => setEffect(page, { ...next, enabled: true })}
                />
              </>
            )
          )}
        </div>
      </div>
    </Dialog>
  );
}
