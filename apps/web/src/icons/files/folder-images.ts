/**
 * The folders of ~/Development Tools have the pictures they have on their
 * owner's Mac; the ones that had none were drawn to match.
 */
const images = import.meta.glob<string>('./folders/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
});

const IMAGE_NAMES: Record<string, string> = {
  'Android-JAVA': 'android-java',
  assembly: 'assembly',
  Ballerina: 'ballerina',
  C: 'c',
  'Chrome Extension Development': 'chrome-extension-development',
  Electron: 'electron',
  Flutter: 'flutter',
  GO: 'go',
  'HTML & CSS': 'html-css',
  JAVA: 'java',
  JavaScript: 'javascript',
  Kotlin: 'kotlin',
  Laravel: 'laravel',
  'Next JS': 'next-js',
  'Node Back-End': 'node-back-end',
  'Oracle DB': 'oracle-db',
  'PHP & My SQL': 'php-my-sql',
  Python: 'python',
  React: 'react',
  'React Native': 'react-native',
  Rust: 'rust',
  'SASS & SCSS': 'sass-scss',
  'Shell Scripts': 'shell-scripts',
  'Spring Boot': 'spring-boot',
  Swift: 'swift',
  'Three.js': 'three-js',
  TypeScript: 'typescript',
  'VSCode Extension Development': 'vscode-extension-development',
};

const DEVELOPMENT_TOOLS = /^\/home\/[^/]+\/Development Tools(?:\/([^/]+))?$/;

/** The picture for a folder, when it's one of those. */
export function folderImageFor(path: string): string | undefined {
  const match = DEVELOPMENT_TOOLS.exec(path);
  if (!match) return undefined;
  const folder = match[1];
  const name = folder === undefined ? 'root' : IMAGE_NAMES[folder];
  return name ? images[`./folders/${name}.png`] : undefined;
}
