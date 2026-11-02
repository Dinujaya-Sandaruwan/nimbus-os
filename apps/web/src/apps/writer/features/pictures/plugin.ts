import { Plugin } from 'prosemirror-state';

import { handlePictureDrop, handlePicturePaste } from './pasteDrop';
import { PictureView } from './pictureView';

/** Draws pictures with their handles, and takes in pictures pasted or dropped on the page. */
export function picturePlugin(): Plugin {
  return new Plugin({
    props: {
      nodeViews: { image: (node, view, getPos) => new PictureView(node, view, getPos) },
      handlePaste: (view, event) => handlePicturePaste(view, event),
      handleDrop: (view, event) => handlePictureDrop(view, event),
    },
  });
}
