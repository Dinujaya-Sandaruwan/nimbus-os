import {
  Accessibility,
  ArrowLeft,
  ArrowRight,
  BookA,
  Hash,
  Languages,
  Lock,
  LockKeyhole,
  MessageSquare,
  MessageSquarePlus,
  SpellCheck,
  SquarePen,
  StickyNote,
  Trash2,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { RibbonGroup, Rows } from '@/components/office/RibbonGroup';

import { Stub } from './Stub';

/** Review, in Excel's order: proofing, comments, notes and protection. */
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
  protectSheet?: ReactNode;
  protectWorkbook?: ReactNode;
  allowEditRanges?: ReactNode;
  notes?: ReactNode;
  newComment?: ReactNode;
  /** Comments' Delete, which deletes the selected cells' comments and notes. */
  deleteComments?: ReactNode;
  previousComment?: ReactNode;
  nextComment?: ReactNode;
  showComments?: ReactNode;
}) {
  return (
    <>
      <RibbonGroup label="Proofing">
        <Stub label="Spelling" icon={<SpellCheck size={22} />} size="large" />
        <Rows>
          <Stub label="Thesaurus" icon={<BookA size={14} />} showLabel />
          <Stub label="Workbook Statistics" icon={<Hash size={14} />} showLabel />
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Accessibility">
        <Stub label="Check Accessibility" icon={<Accessibility size={22} />} size="large" />
      </RibbonGroup>
      <RibbonGroup label="Language">
        <Stub label="Translate" icon={<Languages size={22} />} size="large" />
      </RibbonGroup>
      <RibbonGroup label="Comments">
        {newComment ?? (
          <Stub label="New Comment" icon={<MessageSquarePlus size={22} />} size="large" />
        )}
        <Rows>
          {deleteComments ?? <Stub label="Delete" icon={<Trash2 size={14} />} showLabel />}
          {previousComment ?? (
            <Stub label="Previous Comment" icon={<ArrowLeft size={14} />} showLabel />
          )}
          {nextComment ?? <Stub label="Next Comment" icon={<ArrowRight size={14} />} showLabel />}
        </Rows>
        {showComments ?? (
          <Stub label="Show Comments" icon={<MessageSquare size={22} />} size="large" />
        )}
      </RibbonGroup>
      <RibbonGroup label="Notes">
        {notes ?? <Stub label="Notes" icon={<StickyNote size={22} />} size="large" />}
      </RibbonGroup>
      <RibbonGroup label="Protect">
        {protectSheet ?? <Stub label="Protect Sheet" icon={<Lock size={22} />} size="large" />}
        {protectWorkbook ?? (
          <Stub label="Protect Workbook" icon={<LockKeyhole size={22} />} size="large" />
        )}
        {allowEditRanges ?? (
          <Stub label="Allow Edit Ranges" icon={<SquarePen size={22} />} size="large" />
        )}
      </RibbonGroup>
    </>
  );
}
