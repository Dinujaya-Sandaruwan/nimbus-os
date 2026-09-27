/**
 * The Linux filesystem as VS Code's `file:` scheme, so the Explorer,
 * editors, search and extensions all work on the machine's real files.
 */
import { Emitter, Event } from '@codingame/monaco-vscode-api/vscode/vs/base/common/event';
import {
  Disposable,
  type IDisposable,
} from '@codingame/monaco-vscode-api/vscode/vs/base/common/lifecycle';
import { URI } from '@codingame/monaco-vscode-api/vscode/vs/base/common/uri';
import {
  createFileSystemProviderError,
  FileChangeType,
  FilePermission,
  FileSystemProviderCapabilities,
  FileSystemProviderErrorCode,
  FileType,
  type IFileChange,
  type IFileDeleteOptions,
  type IFileOverwriteOptions,
  type IFileSystemProviderWithFileFolderCopyCapability,
  type IFileSystemProviderWithFileReadWriteCapability,
  type IFileWriteOptions,
  type IStat,
} from '@codingame/monaco-vscode-api/vscode/vs/platform/files/common/files';

import { canWrite } from '@/system/fs/access';
import type { FileEntry } from '@/system/fs';

import type { CodeHost } from '../../host/types';
import { ChangeTracker, type ChangeKind } from './changes';
import { errorMessage, providerErrorCode } from './errors';

const CHANGE_TYPES: Record<ChangeKind, FileChangeType> = {
  added: FileChangeType.ADDED,
  updated: FileChangeType.UPDATED,
  deleted: FileChangeType.DELETED,
};

function fileType(entry: Pick<FileEntry, 'type' | 'targetType'>): FileType {
  switch (entry.type) {
    case 'file':
      return FileType.File;
    case 'directory':
      return FileType.Directory;
    case 'symlink':
      return FileType.SymbolicLink | (entry.targetType ? fileType({ type: entry.targetType }) : 0);
    default:
      return FileType.Unknown;
  }
}

/** Rethrows a desktop error as the kind VS Code understands. */
function rethrow(error: unknown): never {
  const code = providerErrorCode(error) as FileSystemProviderErrorCode;
  throw createFileSystemProviderError(errorMessage(error), code);
}

function fail(message: string, code: FileSystemProviderErrorCode): never {
  throw createFileSystemProviderError(message, code);
}

export class NimbusFileSystemProvider
  extends Disposable
  implements
    IFileSystemProviderWithFileReadWriteCapability,
    IFileSystemProviderWithFileFolderCopyCapability
{
  readonly capabilities =
    FileSystemProviderCapabilities.FileReadWrite |
    FileSystemProviderCapabilities.FileFolderCopy |
    FileSystemProviderCapabilities.PathCaseSensitive |
    FileSystemProviderCapabilities.Trash;

  readonly onDidChangeCapabilities = Event.None;

  private readonly changes = this._register(new Emitter<readonly IFileChange[]>());
  readonly onDidChangeFile = this.changes.event;

  private readonly tracker: ChangeTracker;

  constructor(private readonly host: CodeHost) {
    super();
    this.tracker = new ChangeTracker((dir) => host.fs.list(dir));
    const stop = host.fs.watch((changes) => {
      void this.tracker.resolve(changes).then((resolved) => {
        if (!resolved.length) return;
        this.changes.fire(
          resolved.map(({ kind, path }) => ({
            type: CHANGE_TYPES[kind],
            resource: URI.file(path),
          })),
        );
      });
    });
    this._register({ dispose: stop });
    // The desktop outlives this page, which never gets to dispose the provider.
    window.addEventListener('pagehide', stop, { once: true });
  }

  // Every change is reported (see the tracker), so there is nothing to set up.
  watch(): IDisposable {
    return Disposable.None;
  }

  async stat(resource: URI): Promise<IStat> {
    const entry = await this.host.fs.stat(resource.path).catch(rethrow);
    if (!entry) fail(`${resource.path} does not exist`, FileSystemProviderErrorCode.FileNotFound);
    this.tracker.seen(entry);
    return {
      type: fileType(entry),
      size: entry.size,
      mtime: entry.mtime,
      ctime: entry.mtime,
      permissions: canWrite(entry, this.host.who()) ? undefined : FilePermission.Readonly,
    };
  }

  async readdir(resource: URI): Promise<[string, FileType][]> {
    const entries = await this.host.fs.list(resource.path).catch(rethrow);
    this.tracker.listed(resource.path, entries);
    return entries.map((entry) => [entry.name, fileType(entry)]);
  }

  async readFile(resource: URI): Promise<Uint8Array> {
    const data = await this.host.fs.read(resource.path).catch(rethrow);
    // A view in this realm: the workbench checks `instanceof Uint8Array`.
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }

  async writeFile(resource: URI, content: Uint8Array, opts: IFileWriteOptions): Promise<void> {
    const existing = await this.host.fs.stat(resource.path).catch(rethrow);
    if (existing) {
      if (fileType(existing) & FileType.Directory) {
        fail(`${resource.path} is a folder`, FileSystemProviderErrorCode.FileIsADirectory);
      }
      if (!opts.overwrite) {
        fail(`${resource.path} already exists`, FileSystemProviderErrorCode.FileExists);
      }
    } else if (!opts.create) {
      fail(`${resource.path} does not exist`, FileSystemProviderErrorCode.FileNotFound);
    }
    await this.host.fs.write(resource.path, content).catch(rethrow);
  }

  async mkdir(resource: URI): Promise<void> {
    await this.host.fs.mkdir(resource.path).catch(rethrow);
  }

  async delete(resource: URI, opts: IFileDeleteOptions): Promise<void> {
    if (opts.useTrash) await this.host.fs.trash([resource.path]).catch(rethrow);
    else await this.host.fs.remove(resource.path).catch(rethrow);
  }

  async rename(from: URI, to: URI, opts: IFileOverwriteOptions): Promise<void> {
    await this.clearTarget(to, opts);
    await this.host.fs.rename(from.path, to.path).catch(rethrow);
  }

  async copy(from: URI, to: URI, opts: IFileOverwriteOptions): Promise<void> {
    await this.clearTarget(to, opts);
    await this.host.fs.copy(from.path, to.path).catch(rethrow);
  }

  /** Makes way for a rename or copy, when overwriting is allowed. */
  private async clearTarget(to: URI, opts: IFileOverwriteOptions): Promise<void> {
    const existing = await this.host.fs.stat(to.path).catch(rethrow);
    if (!existing) return;
    if (!opts.overwrite) fail(`${to.path} already exists`, FileSystemProviderErrorCode.FileExists);
    await this.host.fs.remove(to.path).catch(rethrow);
  }
}
