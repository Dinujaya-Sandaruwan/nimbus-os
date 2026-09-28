/** What the list and icon views share: their props and how an item responds to the pointer. */
import type { Id, ProjectItem } from '../../shared/model/types';
import type { Row } from './rows';

export interface ItemEvents {
  /** Pointer pressed on an item: selects it. */
  press: (event: React.PointerEvent, id: Id) => void;
  /** Plain click: narrows a multiple selection down to the item. */
  click: (event: React.MouseEvent, id: Id) => void;
  open: (item: ProjectItem) => void;
  contextMenu: (event: React.MouseEvent, id: Id) => void;
  dragStart: (event: React.DragEvent, id: Id) => void;
  /** Drags over and onto a bin; null is the open bin. */
  dragOver: (event: React.DragEvent, binId: Id | null) => void;
  drop: (event: React.DragEvent, binId: Id | null) => void;
}

export interface ViewProps {
  rows: Row[];
  offline: ReadonlySet<Id>;
  selected: ReadonlySet<Id>;
  /** The bin a drag would drop into, highlighted. */
  dropTarget: Id | null;
  events: ItemEvents;
}

/** Pointer and drag handlers for an item's row or tile. */
export function itemHandlers(item: ProjectItem, events: ItemEvents) {
  const bin = item.kind === 'bin';
  return {
    draggable: true,
    onPointerDown: (event: React.PointerEvent) => {
      events.press(event, item.id);
    },
    onClick: (event: React.MouseEvent) => {
      events.click(event, item.id);
    },
    onDoubleClick: () => {
      events.open(item);
    },
    onContextMenu: (event: React.MouseEvent) => {
      events.contextMenu(event, item.id);
    },
    onDragStart: (event: React.DragEvent) => {
      events.dragStart(event, item.id);
    },
    ...(bin && {
      onDragOver: (event: React.DragEvent) => {
        events.dragOver(event, item.id);
      },
      onDrop: (event: React.DragEvent) => {
        events.drop(event, item.id);
      },
    }),
  };
}
