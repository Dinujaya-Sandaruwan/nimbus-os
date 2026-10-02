import { AlignmentGroup } from './AlignmentGroup';
import { FontGroup } from './FontGroup';
import { NumberGroup } from './NumberGroup';

/** Home's Font, Alignment and Number groups, in Excel's order. */
export function FormatGroups() {
  return (
    <>
      <FontGroup />
      <AlignmentGroup />
      <NumberGroup />
    </>
  );
}
