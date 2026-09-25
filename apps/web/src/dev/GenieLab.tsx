import { useEffect } from 'react';

import { playGenie, type DockEdge } from '@/shell/genie/genie';

/** Development page (#genie) that plays the genie effect on a test card. */
export default function GenieLab() {
  useEffect(() => {
    const image = document.createElement('canvas');
    image.width = 640;
    image.height = 400;
    const ctx = image.getContext('2d');
    if (!ctx) return;
    const gradient = ctx.createLinearGradient(0, 0, 640, 400);
    gradient.addColorStop(0, '#6366f1');
    gradient.addColorStop(1, '#ec4899');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 640, 400);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px sans-serif';
    ctx.fillText('Genie', 40, 90);
    for (let y = 120; y < 400; y += 40) ctx.fillRect(40, y, 560, 12);

    const edge = (new URLSearchParams(window.location.search).get('edge') ?? 'bottom') as DockEdge;
    const t = Number(new URLSearchParams(window.location.search).get('t') ?? '-1');
    const from = { x: 280, y: 122, width: 720, height: 460 };
    const to =
      edge === 'bottom'
        ? { x: 606, y: 734, width: 52, height: 52 }
        : edge === 'left'
          ? { x: 8, y: window.innerHeight / 2 - 26, width: 52, height: 52 }
          : { x: window.innerWidth - 60, y: window.innerHeight / 2 - 26, width: 52, height: 52 };
    let stop = false;
    const loop = async () => {
      while (!stop) {
        await playGenie({
          image,
          from,
          to,
          edge,
          duration: t >= 0 ? 1e9 : 900,
          freezeAt: t >= 0 ? t : undefined,
        });
        await playGenie({ image, from, to, edge, reverse: true, duration: 700 });
      }
    };
    void loop();
    return () => {
      stop = true;
    };
  }, []);
  return <div style={{ position: 'fixed', inset: 0, background: '#1e293b' }} />;
}
