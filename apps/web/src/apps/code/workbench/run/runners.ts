/** How the Run button runs a file in the machine, by its extension. */
import { quote } from '../shell';

export interface Runner {
  /** The language, for messages. */
  name: string;
  /** The Alpine packages it needs, each with a file that is there once it is installed. */
  needs: Record<string, string>;
  /** The command that runs `file` (a name in the current directory); `out` is a scratch path. */
  command(file: string, out: string): string;
}

const interpreted = (name: string, program: string, pkg: string): Runner => ({
  name,
  needs: { [pkg]: `/usr/bin/${program}` },
  command: (file) => `${program} ${file}`,
});

/** Compiles to `out`, then runs it. */
const compiled = (name: string, compiler: string, needs: Record<string, string>): Runner => ({
  name,
  needs,
  command: (file, out) => `${compiler} ${file} -o ${out} && ${out}`,
});

const C_HEADERS = { 'musl-dev': '/usr/include/stdio.h' };

const javascript = interpreted('JavaScript', 'node', 'nodejs');
// Node strips the types itself.
const typescript: Runner = {
  ...javascript,
  name: 'TypeScript',
  command: (file) => `node --disable-warning=ExperimentalWarning ${file}`,
};
const python = interpreted('Python', 'python3', 'python3');

const RUNNERS: Record<string, Runner> = {
  js: javascript,
  mjs: javascript,
  cjs: javascript,
  ts: typescript,
  mts: typescript,
  py: python,
  sh: { name: 'Shell', needs: {}, command: (file) => `sh ${file}` },
  bash: interpreted('Bash', 'bash', 'bash'),
  c: compiled('C', 'gcc', { gcc: '/usr/bin/gcc', ...C_HEADERS }),
  cpp: compiled('C++', 'g++', { 'g++': '/usr/bin/g++', ...C_HEADERS }),
  cc: compiled('C++', 'g++', { 'g++': '/usr/bin/g++', ...C_HEADERS }),
  go: { name: 'Go', needs: { go: '/usr/bin/go' }, command: (file) => `go run ${file}` },
  rs: compiled('Rust', 'rustc', { rust: '/usr/bin/rustc' }),
  rb: interpreted('Ruby', 'ruby', 'ruby'),
  pl: interpreted('Perl', 'perl', 'perl'),
  php: interpreted('PHP', 'php', 'php83'),
  lua: interpreted('Lua', 'lua5.4', 'lua5.4'),
  r: interpreted('R', 'Rscript', 'R'),
  exs: interpreted('Elixir', 'elixir', 'elixir'),
  ml: interpreted('OCaml', 'ocaml', 'ocaml'),
  nim: {
    name: 'Nim',
    needs: { nim: '/usr/bin/nim', gcc: '/usr/bin/gcc', ...C_HEADERS },
    command: (file, out) => `nim compile --run --hints:off --out:${out} ${file}`,
  },
  rkt: interpreted('Racket', 'racket', 'racket'),
  tcl: interpreted('Tcl', 'tclsh', 'tcl'),
};

/** The extensions the Run button handles. */
export const RUNNABLE = Object.keys(RUNNERS);

export function runnerFor(path: string): Runner | undefined {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return undefined;
  const ext = name.slice(dot + 1).toLowerCase();
  return Object.hasOwn(RUNNERS, ext) ? RUNNERS[ext] : undefined;
}

/** The line typed into a terminal to run `path`: from its folder, installing `install` first. */
export function runLine(runner: Runner, path: string, install: string[] = []): string {
  const slash = path.lastIndexOf('/');
  const dir = path.slice(0, slash) || '/';
  const name = path.slice(slash + 1);
  const stem = name.includes('.') ? name.slice(0, name.lastIndexOf('.')) : name;
  // A name starting with - would be taken for an option.
  const file = quote(name.startsWith('-') ? `./${name}` : name);
  const out = quote(`/tmp/${stem}`);
  const setup = install.length > 0 ? `sudo apk add ${install.map(quote).join(' ')} && ` : '';
  return `cd ${quote(dir)} && ${setup}${runner.command(file, out)}`;
}
