import { shade, widthOf, type Bitmap } from './art';

/** A bitmap drawn as SVG squares, for the icon and the title screen. */
export function PixelArt({
  bitmap,
  color,
  x = 0,
  y = 0,
  size = 1,
}: {
  bitmap: Bitmap;
  color: string;
  x?: number;
  y?: number;
  /** Size of one pixel. */
  size?: number;
}) {
  const light = shade(color, 0.45);
  const dark = shade(color, -0.5);
  return (
    <g shapeRendering="crispEdges">
      {bitmap.flatMap((row, py) =>
        Array.from({ length: row.length }, (_, px) => row.charAt(px)).map((c, px) =>
          c === '.' ? null : (
            <rect
              key={`${px},${py}`}
              x={x + px * size}
              y={y + py * size}
              width={size}
              height={size}
              fill={c === '+' ? light : c === '-' ? dark : c === 'o' ? '#fff' : color}
            />
          ),
        ),
      )}
    </g>
  );
}

/** A bitmap on its own, `scale` CSS pixels per pixel. */
export function PixelSprite({
  bitmap,
  color,
  scale = 2,
}: {
  bitmap: Bitmap;
  color: string;
  scale?: number;
}) {
  const w = widthOf(bitmap);
  const h = bitmap.length;
  return (
    <svg width={w * scale} height={h * scale} viewBox={`0 0 ${w} ${h}`} aria-hidden>
      <PixelArt bitmap={bitmap} color={color} />
    </svg>
  );
}
