import { cleanup, render, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { VaultIndex } from '../../shared/data/VaultIndex';
import type { VaultNavigator } from '../../shared/types';

import { LazyNoteEditor } from './LazyNoteEditor';

const gate = vi.hoisted(() => {
  let release: () => void = () => undefined;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { ready, release: () => release() };
});

vi.mock('./NoteEditor', async () => {
  await gate.ready;
  return { NoteEditor: () => <div>Loaded editor</div> };
});

afterEach(cleanup);

describe('LazyNoteEditor', () => {
  it('fetches the editor only when shown, and stands in until it arrives', async () => {
    render(
      <LazyNoteEditor
        text=""
        onChange={() => undefined}
        notes={[]}
        sessionKey="lazy"
        rel="a.md"
        root="/v"
        io={{ read: () => Promise.resolve(new Uint8Array()) }}
        index={{
          subscribe: () => () => undefined,
          textOf: () => null,
          getSnapshot: () => ({}) as ReturnType<VaultIndex['getSnapshot']>,
        }}
        nav={{} as VaultNavigator}
        resolve={() => null}
        listed
      />,
    );
    expect(screen.getByRole('status', { name: 'Opening the editor' })).toBeInTheDocument();
    expect(screen.queryByText('Loaded editor')).toBeNull();

    await act(async () => {
      gate.release();
      await gate.ready;
    });
    expect(await screen.findByText('Loaded editor')).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
  });
});
