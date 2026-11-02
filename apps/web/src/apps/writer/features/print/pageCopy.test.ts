import { describe, expect, it } from 'vitest';
import type { EditorView } from 'prosemirror-view';

import { pageCopy } from './pageCopy';

/** One page of Print Layout whose footer ends in a page number, as ProseMirror draws it. */
function view(): EditorView {
  const host = document.createElement('div');
  host.innerHTML = `
    <div data-sheets="">
      <div data-sheet="0"><footer>
        <img src="data:image/png;base64,AA" alt="Logo"><img class="ProseMirror-separator" alt="">
      </footer></div>
      <div data-body=""><div class="ProseMirror" contenteditable="true"><p>Words</p></div></div>
    </div>`;
  document.body.append(host);
  const dom = host.querySelector('.ProseMirror');
  return { dom } as unknown as EditorView;
}

describe('pageCopy', () => {
  it("leaves off ProseMirror's separators, which can't be drawn as pictures", () => {
    const copy = pageCopy(view(), 0);
    if (!copy) throw new Error('No copy');
    const images = [...copy.querySelectorAll('img')];
    expect(images.map((image) => image.alt)).toEqual(['Logo']);
  });
});
