import { getApp } from '@/apps/registry';
import type { AppProps } from '@/apps/types';
import { PRODUCT_NAME, TAGLINE } from '@/components/brand/brand';
import { PepolLogo } from '@/components/brand/PepolLogo';
import { formatBytes } from '@/lib/format';
import { machine } from '@/system/vm/machine';

import styles from './About.module.css';

/** "About Nimbus", or "About <App>" when launched from an app's menu. */
export default function AboutApp({ args }: AppProps) {
  const app = typeof args?.app === 'string' ? getApp(args.app) : undefined;
  const info = machine.info;

  if (app) {
    const Icon = app.icon;
    return (
      <div className={styles.about}>
        <Icon size={96} />
        <h1>{app.name}</h1>
        <p className={styles.subtitle}>{app.description}</p>
        <p className={styles.version}>
          {PRODUCT_NAME} {__APP_VERSION__}
        </p>
      </div>
    );
  }

  const rows: [string, string][] = [
    ['Version', __APP_VERSION__],
    ['System', `Alpine Linux ${info?.alpine ?? '—'}`],
    ['Kernel', `Linux ${info?.kernel ?? '—'} (i686)`],
    ['Memory', info ? formatBytes(info.memorySize) : '—'],
    ['Emulator', 'v86 (WebAssembly)'],
  ];

  return (
    <div className={styles.about}>
      <div className={styles.logo}>
        <PepolLogo size={88} />
      </div>
      <h1>{PRODUCT_NAME}</h1>
      <p className={styles.tagline} lang="si">
        {TAGLINE}
      </p>
      <p className={styles.subtitle}>A desktop in your browser, powered by real Linux.</p>
      <dl className={styles.specs}>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
