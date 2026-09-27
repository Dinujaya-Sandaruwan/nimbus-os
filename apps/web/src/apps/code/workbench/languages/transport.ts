/**
 * A language server's standard input and output as Language Server
 * Protocol messages, framed with Content-Length headers.
 */
import {
  Disposable,
  ReadableStreamMessageReader,
  WriteableStreamMessageWriter,
} from 'vscode-jsonrpc/browser';
import type { MessageTransports } from 'vscode-languageclient/browser';

import type { ProcessSession } from '@/system/vm/agent';

type Stream = ConstructorParameters<typeof ReadableStreamMessageReader>[0] &
  ConstructorParameters<typeof WriteableStreamMessageWriter>[0];

const NEVER = () => Disposable.create(() => undefined);

/** Adapts a process to the streams vscode-jsonrpc reads and writes. */
function processStream(process: ProcessSession): Stream {
  const exited = (listener: () => void) => Disposable.create(process.onExit(() => listener()));
  return {
    // A copy in this realm: the output arrives from the desktop's.
    onData: (listener) =>
      Disposable.create(process.onData((data) => listener(new Uint8Array(data)))),
    onClose: exited,
    onEnd: exited,
    onError: NEVER,
    write(data: Uint8Array | string) {
      process.write(data);
      return Promise.resolve();
    },
    end: () => process.end(),
  };
}

export function processTransports(process: ProcessSession): MessageTransports {
  const stream = processStream(process);
  return {
    reader: new ReadableStreamMessageReader(stream),
    writer: new WriteableStreamMessageWriter(stream),
    detached: false,
  };
}
