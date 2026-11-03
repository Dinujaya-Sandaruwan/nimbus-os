import type { ComponentType } from 'react';

import type { IconProps } from '@/icons/AppIcon';
import { FileIcon } from '@/icons/files/FileIcon';

const modules = import.meta.glob<Record<string, ComponentType<IconProps>>>('../icons/apps/*.tsx', {
  eager: true,
});

const SAMPLE_FILES: [string, 'file' | 'directory' | 'symlink', number][] = [
  ['Documents', 'directory', 0o755],
  ['Downloads', 'directory', 0o755],
  ['Books', 'directory', 0o755],
  ['Music', 'directory', 0o755],
  ['Pictures', 'directory', 0o755],
  ['Projects', 'directory', 0o755],
  ['notes.txt', 'file', 0o644],
  ['README.md', 'file', 0o644],
  ['main.py', 'file', 0o644],
  ['report.pdf', 'file', 0o644],
  ['song.mp3', 'file', 0o644],
  ['clip.mp4', 'file', 0o644],
  ['backup.tar.gz', 'file', 0o644],
  ['photo.png', 'file', 0o644],
  ['busybox', 'file', 0o755],
  ['data.csv', 'file', 0o644],
  ['link', 'symlink', 0o777],
];

/** Development page (#icons) showing every app icon at several sizes. */
export default function IconGallery() {
  const icons = Object.values(modules).flatMap((module) => Object.entries(module));
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        overflow: 'auto',
        padding: 32,
        background: 'linear-gradient(135deg, #3b4a8f, #9a5ab8)',
        color: '#fff',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, marginBottom: 32 }}>
        {SAMPLE_FILES.map(([name, type, mode]) => (
          <figure key={name} style={{ margin: 0, textAlign: 'center', fontSize: 11 }}>
            <FileIcon
              entry={{ name, path: `/home/user/${name}`, type, mode }}
              home="/home/user"
              size={80}
            />
            <figcaption>{name}</figcaption>
          </figure>
        ))}
      </div>
      {[128, 64, 32].map((size) => (
        <div key={size} style={{ display: 'flex', flexWrap: 'wrap', gap: 24, marginBottom: 32 }}>
          {icons.map(([name, Icon]) => (
            <figure key={name} style={{ margin: 0, textAlign: 'center', fontSize: 11 }}>
              <Icon size={size} />
              {size === 128 && <figcaption>{name.replace('Icon', '')}</figcaption>}
            </figure>
          ))}
        </div>
      ))}
    </div>
  );
}
