import type { ReactNode } from 'react';

import { RibbonGroup, Rows } from '@/components/office/RibbonGroup';

/** Review, in Excel's order: comments, notes and protection. */
export function ReviewTab({
  protectSheet,
  protectWorkbook,
  allowEditRanges,
  notes,
  newComment,
  deleteComments,
  previousComment,
  nextComment,
  showComments,
}: {
  /** Protect Sheet, and Unprotect Sheet on a protected one. */
  protectSheet: ReactNode;
  protectWorkbook: ReactNode;
  allowEditRanges: ReactNode;
  notes: ReactNode;
  newComment: ReactNode;
  /** Comments' Delete, which deletes the selected cells' comments and notes. */
  deleteComments: ReactNode;
  previousComment: ReactNode;
  nextComment: ReactNode;
  showComments: ReactNode;
}) {
  return (
    <>
      <RibbonGroup label="Comments">
        {newComment}
        <Rows>
          {deleteComments}
          {previousComment}
          {nextComment}
        </Rows>
        {showComments}
      </RibbonGroup>
      <RibbonGroup label="Notes">{notes}</RibbonGroup>
      <RibbonGroup label="Protect">
        {protectSheet}
        {protectWorkbook}
        {allowEditRanges}
      </RibbonGroup>
    </>
  );
}
