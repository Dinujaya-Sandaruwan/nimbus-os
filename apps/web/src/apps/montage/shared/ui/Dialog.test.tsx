import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Dialog } from './Dialog';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('Dialog', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  const mount = (pending: boolean) => {
    const onOk = vi.fn();
    const host = document.body.appendChild(document.createElement('div'));
    act(() => {
      createRoot(host).render(
        <Dialog title="Test" okLabel="Go" pending={pending} onOk={onOk} onCancel={vi.fn()}>
          <input />
        </Dialog>,
      );
    });
    const ok = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Go');
    const input = host.querySelector('input');
    if (!ok || !input) throw new Error('Dialog did not render');
    return { ok, input, onOk };
  };

  const pressEnter = (input: HTMLInputElement) => {
    act(() => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
  };

  const mountIn = (host: HTMLElement) => {
    const root = createRoot(host);
    const show = (open: boolean) => {
      act(() => {
        root.render(
          open ? (
            <Dialog title="Test" onOk={vi.fn()} onCancel={vi.fn()}>
              <input />
            </Dialog>
          ) : null,
        );
      });
    };
    return show;
  };

  it('gives the focus back to what had it when it closes', () => {
    const workspace = document.body.appendChild(document.createElement('div'));
    workspace.tabIndex = -1;
    const button = workspace.appendChild(document.createElement('button'));
    const show = mountIn(workspace.appendChild(document.createElement('div')));
    button.focus();
    show(true);
    expect(document.activeElement?.tagName).toBe('INPUT');
    show(false);
    expect(document.activeElement).toBe(button);
  });

  it('falls back to the workspace when nothing there had the focus, so shortcuts still work', () => {
    const workspace = document.body.appendChild(document.createElement('div'));
    workspace.tabIndex = -1;
    const show = mountIn(workspace.appendChild(document.createElement('div')));
    expect(document.activeElement).toBe(document.body);
    show(true);
    show(false);
    expect(document.activeElement).toBe(workspace);
  });

  it('runs OK from the button and from Enter', () => {
    const { ok, input, onOk } = mount(false);
    expect(ok.getAttribute('aria-busy')).toBeNull();
    act(() => {
      ok.click();
    });
    pressEnter(input);
    expect(onOk).toHaveBeenCalledTimes(2);
  });

  it('ignores repeat clicks and Enter while pending, keeping the label for its size', () => {
    const { ok, input, onOk } = mount(true);
    expect(ok.getAttribute('aria-busy')).toBe('true');
    expect(ok.disabled).toBe(true);
    expect(ok.textContent).toBe('Go');
    act(() => {
      ok.click();
    });
    pressEnter(input);
    expect(onOk).not.toHaveBeenCalled();
  });
});
