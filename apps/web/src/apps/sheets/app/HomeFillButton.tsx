import { runFlashFill } from '../features/datatools';
import { FillButton } from '../features/fill/FillButton';
import { useSheetsStore } from '../shared/store/store';

/** Home > Fill, whose menu's Flash Fill comes from the data tools. */
export function HomeFillButton() {
  const store = useSheetsStore();
  return <FillButton flashFill={() => runFlashFill(store)} />;
}
