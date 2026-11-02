import { ImagePlus, Loader2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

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

type Theme = 'light' | 'dark';

const THEMES: { theme: Theme; label: string }[] = [
  { theme: 'light', label: 'Light' },
  { theme: 'dark', label: 'Dark' },
];

export function WallpaperPane() {
  const window = useWindow();
  const update = useSettingsStore((s) => s.update);
  const dark = useIsDark();
  const wallpaperLight = useSettingsStore((s) => s.wallpaperLight);
  const wallpaperDark = useSettingsStore((s) => s.wallpaperDark);
  const inUse: Theme = dark ? 'dark' : 'light';
  /** The theme the pictures below apply to: the one showing, until the user picks the other. */
  const [picked, setPicked] = useState<Theme | null>(null);
  const editing = picked ?? inUse;
  const current = editing === 'dark' ? wallpaperDark : wallpaperLight;
  const choose = (wallpaper: string) =>
    update(editing === 'dark' ? { wallpaperDark: wallpaper } : { wallpaperLight: wallpaper });
  const [adding, setAdding] = useState(false);
  const custom = useCustomWallpapers((s) => s.items);
  const uploadRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void useCustomWallpapers.getState().load();
  }, []);

  const pictureOf = (id: string) => {
    const item = custom.find((entry) => `${CUSTOM_PREFIX}${entry.id}` === id);
    return item ?? findWallpaper(id);
  };

  const add = async (image: Blob, title: string) => {
    setAdding(true);
    try {
      choose(await useCustomWallpapers.getState().add(image, title));
    } catch (error) {
      await showDialog({
        title: 'That picture can’t be used as wallpaper.',
        message: error instanceof Error ? error.message : String(error),
        windowId: window.id,
        buttons: [{ label: 'OK', value: null, role: 'default' }],
      });
    } finally {
      setAdding(false);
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
      <div className={styles.wallpaperThemes} role="group" aria-label="Choose a picture for">
        {THEMES.map(({ theme, label }) => {
          const picture = pictureOf(theme === 'dark' ? wallpaperDark : wallpaperLight);
          return (
            <button
              key={theme}
              type="button"
              className={styles.wallpaperTheme}
              aria-pressed={editing === theme}
              onClick={() => setPicked(theme)}
            >
              <span
                className={styles.wallpaperPreview}
                style={{ backgroundImage: `url(${picture.url})` }}
              />
              <strong>{label}</strong>
              <small>{theme === inUse ? `${picture.name} · Showing now` : picture.name}</small>
            </button>
          );
        })}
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
            disabled={adding}
            onClick={(event) =>
              openContextMenu(event, [
                { label: 'From Files…', onSelect: () => void fromFiles() },
                { label: 'From This Computer…', onSelect: () => uploadRef.current?.click() },
              ])
            }
          >
            {adding ? (
              <Loader2 size={20} className={styles.wallpaperSpin} />
            ) : (
              <ImagePlus size={20} />
            )}
            {adding ? 'Adding…' : 'Add Picture'}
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
