/**
 * The language servers Code starts in the machine, for IntelliSense in
 * languages the workbench only colours by itself.
 */

export interface LanguageServer {
  /** Also the name of its setting. */
  id: string;
  /** The language, for messages. */
  name: string;
  /** The VS Code language ids it serves. */
  languages: string[];
  /** The command that starts it, speaking the protocol on standard input and output. */
  command: string;
  /** The Alpine packages it needs, each with a file that is there once it is installed. */
  needs: Record<string, string>;
}

export const SERVERS: LanguageServer[] = [
  {
    id: 'python',
    name: 'Python',
    languages: ['python'],
    command: 'pylsp',
    // With the linters pylsp reports problems through.
    needs: {
      'py3-lsp-server': '/usr/bin/pylsp',
      'py3-pyflakes': '/usr/bin/pyflakes',
      'py3-pycodestyle': '/usr/bin/pycodestyle',
    },
  },
  {
    id: 'c',
    name: 'C and C++',
    languages: ['c', 'cpp'],
    command: 'clangd',
    needs: {
      'clang20-extra-tools': '/usr/bin/clangd',
      'clang20-headers': '/usr/lib/llvm20/lib/clang/20/include/stddef.h',
      'musl-dev': '/usr/include/stdio.h',
    },
  },
  {
    id: 'go',
    name: 'Go',
    languages: ['go'],
    command: 'gopls',
    needs: { gopls: '/usr/bin/gopls', go: '/usr/bin/go' },
  },
  {
    id: 'rust',
    name: 'Rust',
    languages: ['rust'],
    command: 'rust-analyzer',
    needs: { 'rust-analyzer': '/usr/bin/rust-analyzer', cargo: '/usr/bin/cargo' },
  },
  {
    id: 'lua',
    name: 'Lua',
    languages: ['lua'],
    command: 'lua-language-server',
    needs: { 'lua-language-server': '/usr/bin/lua-language-server' },
  },
  {
    id: 'toml',
    name: 'TOML',
    languages: ['toml'],
    command: 'taplo lsp stdio',
    needs: { taplo: '/usr/bin/taplo' },
  },
];

export function serverFor(languageId: string): LanguageServer | undefined {
  return SERVERS.find((server) => server.languages.includes(languageId));
}
