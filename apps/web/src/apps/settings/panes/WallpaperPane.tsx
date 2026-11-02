import { ImagePlus, X } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { DEFAULT_WALLPAPERS, findWallpaper, WALLPAPERS } from '@/assets/wallpapers';
import { openContextMenu } from '@/shell/menu/context-menu';
import { useWindow } from '@/shell/window/WindowContext';
import { CUSTOM_PREFIX, useCustomWallpapers } from '@/stores/custom-wallpapers';
import { showDialog } from '@/stores/dialogs';
import { showOpenDialog } from '@/stores/file-dialogs';
import { useSettingsStore } from '@/stores/settings';
import { fs } from '@/system/fs';
import { basename, stem } from '@/system/fs/paths';
import { typeOfEntry, typeOfName } from '@/system/fs/types';
import { useIsDark } from '@/system/theme';

import { Group } from '../controls';
import styles from '../Settings.module.css';

export function WallpaperPane() {
  const window = useWindow();
  const update = useSettingsStore((s) => s.update);
  const dark = useIsDark();
  const current = useSettingsStore((s) => (dark ? s.wallpaperDark : s.wallpaperLight));
  const choose = (wallpaper: string) =>
    update(dark ? { wallpaperDark: wallpaper } : { wallpaperLight: wallpaper });
  const custom = useCustomWallpapers((s) => s.items);
  const uploadRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void useCustomWallpapers.getState().load();
  }, []);

  const currentCustom = custom.find((item) => `${CUSTOM_PREFIX}${item.id}` === current);
  const preview = currentCustom?.url ?? findWallpaper(current).url;
  const name = currentCustom?.name ?? findWallpaper(current).name;

  const add = async (image: Blob, title: string) => {
    try {
      choose(await useCustomWallpapers.getState().add(image, title));
    } catch (error) {
      await showDialog({
        title: 'That picture can’t be used as wallpaper.',
        message: error instanceof Error ? error.message : String(error),
        windowId: window.id,
        buttons: [{ label: 'OK', value: null, role: 'default' }],
      });
    }
  };

  const fromFiles = async () => {
    const path = await showOpenDialog({
      windowId: window.id,
      title: 'Choose a Picture',
      acceptLabel: 'Choose',
      accept: (entry) => typeOfEntry(entry).category === 'image',
    });
    if (!path) return;
    const data = await fs.read(path);
    await add(new Blob([data], { type: typeOfName(basename(path)).mime }), stem(basename(path)));
  };

  return (
    <>
      <div className={styles.wallpaperHero}>
        <div className={styles.wallpaperPreview} style={{ backgroundImage: `url(${preview})` }} />
        <div>
          <strong>{name}</strong>
          <small>Desktop and lock screen</small>
        </div>
      </div>
      <Group title="Nimbus">
        <div className={styles.wallpaperGrid}>
          {WALLPAPERS.map((wallpaper) => (
            <button
              key={wallpaper.id}
              type="button"
              className={styles.wallpaperThumb}
              aria-label={wallpaper.name}
              aria-pressed={current === wallpaper.id}
              title={wallpaper.name}
              style={{ backgroundImage: `url(${wallpaper.thumbnail})` }}
              onClick={() => choose(wallpaper.id)}
            />
          ))}
        </div>
      </Group>
      <Group title="Your Pictures">
        <div className={styles.wallpaperGrid}>
          {custom.map((item) => (
            <div key={item.id} className={styles.wallpaperItem}>
              <button
                type="button"
                className={styles.wallpaperThumb}
                aria-label={item.name}
                aria-pressed={current === `${CUSTOM_PREFIX}${item.id}`}
                title={item.name}
                style={{ backgroundImage: `url(${item.url})` }}
                onClick={() => choose(`${CUSTOM_PREFIX}${item.id}`)}
              />
              <button
                type="button"
                className={styles.wallpaperRemove}
                aria-label={`Remove ${item.name}`}
                onClick={() => {
                  const id = `${CUSTOM_PREFIX}${item.id}`;
                  const { wallpaperLight, wallpaperDark } = useSettingsStore.getState();
                  if (wallpaperLight === id) update({ wallpaperLight: DEFAULT_WALLPAPERS.light });
                  if (wallpaperDark === id) update({ wallpaperDark: DEFAULT_WALLPAPERS.dark });
                  void useCustomWallpapers.getState().remove(item.id);
                }}
              >
                <X size={11} strokeWidth={3} />
              </button>
            </div>
          ))}
          <button
            type="button"
            className={styles.wallpaperAdd}
            onClick={(event) =>
              openContextMenu(event, [
                { label: 'From Files…', onSelect: () => void fromFiles() },
                { label: 'From This Computer…', onSelect: () => uploadRef.current?.click() },
              ])
            }
          >
            <ImagePlus size={20} />
            Add Picture
          </button>
        </div>
        <input
          ref={uploadRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void add(file, stem(file.name));
            event.target.value = '';
          }}
        />
      </Group>
    </>
  );
}
