/**
 * Monaco, bundled with the app so the editor works offline. Its language
 * services run in workers, created on demand by Vite's `?worker` imports.
 */
import * as monaco from 'monaco-editor';
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker';
import CssWorker from 'monaco-editor/language/css/css.worker.js?worker';
import HtmlWorker from 'monaco-editor/language/html/html.worker.js?worker';
import JsonWorker from 'monaco-editor/language/json/json.worker.js?worker';
import TsWorker from 'monaco-editor/language/typescript/ts.worker.js?worker';

self.MonacoEnvironment = {
  getWorker(_id: string, label: string): Worker {
    switch (label) {
      case 'json':
        return new JsonWorker();
      case 'css':
      case 'scss':
      case 'less':
        return new CssWorker();
      case 'html':
      case 'handlebars':
      case 'razor':
        return new HtmlWorker();
      case 'typescript':
      case 'javascript':
        return new TsWorker();
      default:
        return new EditorWorker();
    }
  },
};

// Themes that sit on the desktop's surface colours instead of Monaco's own.
monaco.editor.defineTheme('nimbus-light', {
  base: 'vs',
  inherit: true,
  rules: [],
  colors: {
    'editor.background': '#fcfcfe',
    'editorGutter.background': '#fcfcfe',
    'editorLineNumber.foreground': '#a3a8b8',
    'editorLineNumber.activeForeground': '#3a3f50',
    'editor.lineHighlightBackground': '#f1f3f9',
    'editor.lineHighlightBorder': '#00000000',
  },
});

monaco.editor.defineTheme('nimbus-dark', {
  base: 'vs-dark',
  inherit: true,
  rules: [],
  colors: {
    'editor.background': '#1e1f25',
    'editorGutter.background': '#1e1f25',
    'editorLineNumber.foreground': '#5b6070',
    'editorLineNumber.activeForeground': '#c8ccd8',
    'editor.lineHighlightBackground': '#26272f',
    'editor.lineHighlightBorder': '#00000000',
  },
});

export { monaco };
