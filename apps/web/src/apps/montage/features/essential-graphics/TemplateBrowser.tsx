/**
 * Essential Graphics' Browse tab: the title templates, each drawn as it
 * looks, to add at the playhead or drag onto a track in the Timeline.
 */
import { useEffect, useRef } from 'react';

import { addTemplate } from '../../shared/commands/graphics';
import { setDraggedTemplate } from '../../shared/dnd';
import { drawLayer } from '../../shared/graphics/draw';
import { TEMPLATE_SIZE, TEMPLATES, type GraphicTemplate } from '../../shared/graphics/templates';
import { useMontageStore } from '../../shared/store/store';
import styles from './EssentialGraphics.module.css';

const THUMB_WIDTH = 128;

function Thumbnail({ template }: { template: GraphicTemplate }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context || typeof OffscreenCanvas === 'undefined') return;
    const draw = () => {
      const offscreen = new OffscreenCanvas(canvas.width, canvas.height);
      const target = offscreen.getContext('2d');
      if (!target) return;
      const scale = canvas.width / TEMPLATE_SIZE.width;
      // Rolls and crawls are shown halfway, so something of them is on the picture.
      for (const layer of template.layers)
        drawLayer(target, layer.type, layer.values ?? {}, scale, TEMPLATE_SIZE, 0.5);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(offscreen, 0, 0);
    };
    draw();
    // Redrawn once the type faces load, which measure differently.
    let live = true;
    void document.fonts.ready.then(() => {
      if (live) draw();
    });
    return () => {
      live = false;
    };
  }, [template]);
  const pixels = Math.min(2, window.devicePixelRatio || 1);
  const width = Math.round(THUMB_WIDTH * pixels);
  const height = Math.round((width * TEMPLATE_SIZE.height) / TEMPLATE_SIZE.width);
  return <canvas ref={ref} className={styles.thumbnail} width={width} height={height} />;
}

interface Props {
  /** Called with a template's new graphic, which is then edited. */
  onAdded: () => void;
}

export function TemplateBrowser({ onAdded }: Props) {
  const store = useMontageStore();
  const add = (template: GraphicTemplate) => {
    if (addTemplate(store, template)) onAdded();
  };
  return (
    <ul className={styles.templates} aria-label="Templates">
      {TEMPLATES.map((template) => (
        <li key={template.id}>
          <button
            type="button"
            className={styles.template}
            title={`${template.description}. Click to add it at the playhead, or drag it onto a track.`}
            draggable
            onDragStart={(event) => {
              setDraggedTemplate(event.dataTransfer, template.id);
            }}
            onClick={() => {
              add(template);
            }}
          >
            <Thumbnail template={template} />
            <span className={styles.templateName}>{template.name}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
