import { keymap } from 'prosemirror-keymap';
import { Plugin, TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

import { notify } from '@/stores/notifications';
import { openPath, openUrl } from '@/system/open';

import { withCtrl } from '../../shared/editor/keys';
import { openDialog } from '../../shared/editor/store';

import { destination, LINK_DIALOG, linkRunAt, markFollowed, type LinkRun } from './link';

/** Opens Insert Hyperlink. */
export const LINK_KEY = 'Mod-k';

export function linkKeymap(): Plugin {
  return keymap(withCtrl({ [LINK_KEY]: openDialog(LINK_DIALOG) }));
}

/** Goes where a link points: the Web app, the file's app, or a place in the document. */
export function followLink(view: EditorView, link: LinkRun): void {
  const to = destination(view.state.doc, link);
  if (to.kind === 'missing') {
    notify({
      appId: 'writer',
      title: 'Writer can’t follow this link',
      body: link.anchor
        ? `The bookmark “${link.anchor}” isn’t in this document.`
        : `“${link.href}” isn’t a web page or a file.`,
    });
    return;
  }
  if (to.kind === 'mail') {
    notify({
      appId: 'writer',
      title: 'There’s no e-mail app',
      body: `Nimbus can’t send mail to ${link.href.replace(/^mailto:/i, '').split('?')[0] ?? ''}.`,
    });
    return;
  }
  markFollowed(link)(view.state, view.dispatch);
  if (to.kind === 'web') openUrl(to.url);
  else if (to.kind === 'file') void openPath(to.path);
  else {
    const { tr } = view.state;
    view.dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(to.pos))).scrollIntoView());
    view.focus();
  }
}

/** Ctrl+Click on a link follows it, as Word does; a plain click puts the cursor in it. */
export function linkClicks(): Plugin {
  return new Plugin({
    props: {
      handleClick(view, _pos, event) {
        if (!(event.ctrlKey || event.metaKey) || event.button !== 0) return false;
        const anchor = (event.target as Element | null)?.closest('a.w-link');
        if (!anchor || !view.dom.contains(anchor)) return false;
        const link = linkRunAt(view.state.doc, view.posAtDOM(anchor, 0));
        if (!link) return false;
        followLink(view, link);
        return true;
      },
    },
  });
}
