import { getApp } from '@/apps/registry';
import { NimbusLogo } from '@/components/brand/NimbusLogo';

import styles from './Notifications.module.css';

export function NotificationIcon({ appId, size = 32 }: { appId: string; size?: number }) {
  const app = getApp(appId);
  if (app && !app.hidden) {
    const Icon = app.icon;
    return <Icon size={size} />;
  }
  return (
    <span className={styles.systemIcon} style={{ width: size, height: size }}>
      <NimbusLogo size={size * 0.72} />
    </span>
  );
}
