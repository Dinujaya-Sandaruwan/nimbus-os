/**
 * What a file is, from its name: a broad category (drives icons and which
 * app opens it), a human-readable kind and a MIME type.
 */
import { extension } from './paths';
import type { FileEntry } from './index';

export type FileCategory =
  | 'folder'
  | 'text'
  | 'code'
  | 'markdown'
  | 'image'
  /** Layered image documents (OpenRaster). */
  | 'design'
  /** Word processor documents. */
  | 'document'
  /** Spreadsheet workbooks. */
  | 'spreadsheet'
  /** Slide decks. */
  | 'presentation'
  | 'pdf'
  /** Books in a reflowing format (EPUB). */
  | 'ebook'
  | 'audio'
  | 'video'
  /** Video editing projects (Montage). */
  | 'video-project'
  | 'archive'
  | 'executable'
  | 'web'
  | 'data'
  | 'unknown';

interface TypeInfo {
  category: FileCategory;
  kind: string;
  mime: string;
}

const TYPES: Record<string, TypeInfo> = {
  txt: { category: 'text', kind: 'Plain Text', mime: 'text/plain' },
  log: { category: 'text', kind: 'Log File', mime: 'text/plain' },
  conf: { category: 'text', kind: 'Configuration File', mime: 'text/plain' },
  cfg: { category: 'text', kind: 'Configuration File', mime: 'text/plain' },
  ini: { category: 'text', kind: 'Configuration File', mime: 'text/plain' },
  md: { category: 'markdown', kind: 'Markdown Document', mime: 'text/markdown' },
  markdown: { category: 'markdown', kind: 'Markdown Document', mime: 'text/markdown' },
  csv: { category: 'data', kind: 'CSV Document', mime: 'text/csv' },
  tsv: { category: 'data', kind: 'TSV Document', mime: 'text/tab-separated-values' },
  json: { category: 'code', kind: 'JSON', mime: 'application/json' },
  yaml: { category: 'code', kind: 'YAML', mime: 'text/yaml' },
  yml: { category: 'code', kind: 'YAML', mime: 'text/yaml' },
  toml: { category: 'code', kind: 'TOML', mime: 'text/plain' },
  xml: { category: 'code', kind: 'XML Document', mime: 'application/xml' },
  js: { category: 'code', kind: 'JavaScript', mime: 'text/javascript' },
  mjs: { category: 'code', kind: 'JavaScript', mime: 'text/javascript' },
  ts: { category: 'code', kind: 'TypeScript', mime: 'text/plain' },
  tsx: { category: 'code', kind: 'TypeScript', mime: 'text/plain' },
  jsx: { category: 'code', kind: 'JavaScript', mime: 'text/javascript' },
  py: { category: 'code', kind: 'Python Script', mime: 'text/x-python' },
  sh: { category: 'code', kind: 'Shell Script', mime: 'text/x-shellscript' },
  c: { category: 'code', kind: 'C Source', mime: 'text/x-c' },
  h: { category: 'code', kind: 'C Header', mime: 'text/x-c' },
  cpp: { category: 'code', kind: 'C++ Source', mime: 'text/x-c++' },
  rs: { category: 'code', kind: 'Rust Source', mime: 'text/plain' },
  go: { category: 'code', kind: 'Go Source', mime: 'text/plain' },
  lua: { category: 'code', kind: 'Lua Script', mime: 'text/plain' },
  rb: { category: 'code', kind: 'Ruby Script', mime: 'text/plain' },
  php: { category: 'code', kind: 'PHP Script', mime: 'text/plain' },
  css: { category: 'code', kind: 'CSS Stylesheet', mime: 'text/css' },
  html: { category: 'web', kind: 'HTML Document', mime: 'text/html' },
  htm: { category: 'web', kind: 'HTML Document', mime: 'text/html' },
  svg: { category: 'image', kind: 'SVG Image', mime: 'image/svg+xml' },
  png: { category: 'image', kind: 'PNG Image', mime: 'image/png' },
  jpg: { category: 'image', kind: 'JPEG Image', mime: 'image/jpeg' },
  jpeg: { category: 'image', kind: 'JPEG Image', mime: 'image/jpeg' },
  gif: { category: 'image', kind: 'GIF Image', mime: 'image/gif' },
  webp: { category: 'image', kind: 'WebP Image', mime: 'image/webp' },
  avif: { category: 'image', kind: 'AVIF Image', mime: 'image/avif' },
  bmp: { category: 'image', kind: 'BMP Image', mime: 'image/bmp' },
  ico: { category: 'image', kind: 'Icon', mime: 'image/x-icon' },
  ora: { category: 'design', kind: 'OpenRaster Image', mime: 'image/openraster' },
  psd: { category: 'design', kind: 'Photoshop Image', mime: 'image/vnd.adobe.photoshop' },
  docx: {
    category: 'document',
    kind: 'Word Document',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  dotx: {
    category: 'document',
    kind: 'Word Template',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.template',
  },
  odt: {
    category: 'document',
    kind: 'OpenDocument Text',
    mime: 'application/vnd.oasis.opendocument.text',
  },
  rtf: { category: 'document', kind: 'Rich Text Document', mime: 'application/rtf' },
  xlsx: {
    category: 'spreadsheet',
    kind: 'Excel Workbook',
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
  xlsm: {
    category: 'spreadsheet',
    kind: 'Excel Macro-Enabled Workbook',
    mime: 'application/vnd.ms-excel.sheet.macroEnabled.12',
  },
  xltx: {
    category: 'spreadsheet',
    kind: 'Excel Template',
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.template',
  },
  ods: {
    category: 'spreadsheet',
    kind: 'OpenDocument Spreadsheet',
    mime: 'application/vnd.oasis.opendocument.spreadsheet',
  },
  pptx: {
    category: 'presentation',
    kind: 'PowerPoint Presentation',
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  },
  potx: {
    category: 'presentation',
    kind: 'PowerPoint Template',
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.template',
  },
  ppsx: {
    category: 'presentation',
    kind: 'PowerPoint Show',
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.slideshow',
  },
  pdf: { category: 'pdf', kind: 'PDF Document', mime: 'application/pdf' },
  epub: { category: 'ebook', kind: 'EPUB Book', mime: 'application/epub+zip' },
  mp3: { category: 'audio', kind: 'MP3 Audio', mime: 'audio/mpeg' },
  wav: { category: 'audio', kind: 'WAV Audio', mime: 'audio/wav' },
  ogg: { category: 'audio', kind: 'Ogg Audio', mime: 'audio/ogg' },
  oga: { category: 'audio', kind: 'Ogg Audio', mime: 'audio/ogg' },
  flac: { category: 'audio', kind: 'FLAC Audio', mime: 'audio/flac' },
  m4a: { category: 'audio', kind: 'AAC Audio', mime: 'audio/mp4' },
  opus: { category: 'audio', kind: 'Opus Audio', mime: 'audio/ogg' },
  mp4: { category: 'video', kind: 'MPEG-4 Video', mime: 'video/mp4' },
  webm: { category: 'video', kind: 'WebM Video', mime: 'video/webm' },
  mov: { category: 'video', kind: 'QuickTime Video', mime: 'video/quicktime' },
  mkv: { category: 'video', kind: 'Matroska Video', mime: 'video/x-matroska' },
  m4v: { category: 'video', kind: 'MPEG-4 Video', mime: 'video/mp4' },
  ogv: { category: 'video', kind: 'Ogg Video', mime: 'video/ogg' },
  montage: {
    category: 'video-project',
    kind: 'Montage Project',
    mime: 'application/x-montage+json',
  },
  zip: { category: 'archive', kind: 'ZIP Archive', mime: 'application/zip' },
  tar: { category: 'archive', kind: 'Tar Archive', mime: 'application/x-tar' },
  gz: { category: 'archive', kind: 'Gzip Archive', mime: 'application/gzip' },
  tgz: { category: 'archive', kind: 'Gzip Archive', mime: 'application/gzip' },
  xz: { category: 'archive', kind: 'XZ Archive', mime: 'application/x-xz' },
  bz2: { category: 'archive', kind: 'Bzip2 Archive', mime: 'application/x-bzip2' },
  apk: { category: 'archive', kind: 'Alpine Package', mime: 'application/gzip' },
};

/** Names of well-known files without an extension. */
const NAMED: Record<string, TypeInfo> = {
  makefile: { category: 'code', kind: 'Makefile', mime: 'text/plain' },
  dockerfile: { category: 'code', kind: 'Dockerfile', mime: 'text/plain' },
  readme: { category: 'text', kind: 'Plain Text', mime: 'text/plain' },
  license: { category: 'text', kind: 'Plain Text', mime: 'text/plain' },
};

export function typeOfName(name: string): TypeInfo {
  return (
    TYPES[extension(name)] ??
    NAMED[name.toLowerCase()] ?? {
      category: 'unknown',
      kind: 'Document',
      mime: 'application/octet-stream',
    }
  );
}

export function typeOfEntry(
  entry: Pick<FileEntry, 'name' | 'type' | 'mode' | 'targetType'>,
): TypeInfo {
  if (
    entry.type === 'directory' ||
    (entry.type === 'symlink' && entry.targetType === 'directory')
  ) {
    return {
      category: 'folder',
      kind: entry.type === 'symlink' ? 'Alias' : 'Folder',
      mime: 'inode/directory',
    };
  }
  const byName = typeOfName(entry.name);
  if (byName.category === 'unknown' && entry.type === 'file' && (entry.mode & 0o111) !== 0) {
    return { category: 'executable', kind: 'Unix Executable', mime: 'application/x-executable' };
  }
  if (entry.type === 'symlink') return { ...byName, kind: 'Alias' };
  return byName;
}

/** Categories that open as text in the editor. */
export function isTextual(category: FileCategory): boolean {
  return (
    category === 'text' ||
    category === 'code' ||
    category === 'markdown' ||
    category === 'data' ||
    category === 'web'
  );
}
