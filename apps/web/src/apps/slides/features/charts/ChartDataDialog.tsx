/** The figures behind a chart, in a small sheet. */
import { Plus, X } from 'lucide-react';
import { useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';

import { selectedElements, useSlidesApi } from '../../shared/store/store';

import styles from './ChartDataDialog.module.css';
import { addRow, addSeries, applyData, dataOf, removeRow, removeSeries } from './dataTable';

export function ChartDataDialog({ onClose }: { onClose: () => void }) {
  const store = useSlidesApi();
  const [target] = useState(() => {
    const [first] = selectedElements(store.getState());
    return first?.kind === 'chart' ? first : null;
  });
  const [data, setData] = useState(() => (target ? dataOf(target) : null));
  const [title, setTitle] = useState(target?.title ?? '');
  if (!target || !data) return null;

  const setValue = (s: number, c: number, text: string) =>
    setData({
      ...data,
      series: data.series.map((series, index) =>
        index === s
          ? {
              ...series,
              values: series.values.map((value, at) => (at === c ? text : value)),
            }
          : series,
      ),
    });

  return (
    <Dialog
      title="Edit Chart Data"
      width={560}
      onCancel={onClose}
      onOk={() => {
        store
          .getState()
          .updateElements(
            [target.id],
            (element) =>
              element.kind === 'chart' ? { ...applyData(element, data), title } : element,
            'Edit Chart Data',
          );
        onClose();
      }}
      extra={
        <>
          <DialogButton onClick={() => setData(addRow(data))}>
            <Plus size={12} /> Row
          </DialogButton>
          <DialogButton onClick={() => setData(addSeries(data))}>
            <Plus size={12} /> Series
          </DialogButton>
        </>
      }
    >
      <label className={styles.title}>
        Chart title
        <input value={title} onChange={(event) => setTitle(event.target.value)} />
      </label>
      <div className={styles.scroller}>
        <table className={styles.sheet}>
          <thead>
            <tr>
              <th aria-label="Category" />
              {data.series.map((series, s) => (
                <th key={s}>
                  <span className={styles.head}>
                    <input
                      aria-label={`Series ${s + 1} name`}
                      value={series.name}
                      onChange={(event) =>
                        setData({
                          ...data,
                          series: data.series.map((each, index) =>
                            index === s ? { ...each, name: event.target.value } : each,
                          ),
                        })
                      }
                    />
                    <button
                      type="button"
                      aria-label={`Remove ${series.name}`}
                      title="Remove this series"
                      disabled={data.series.length <= 1}
                      onClick={() => setData(removeSeries(data, s))}
                    >
                      <X size={12} />
                    </button>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.categories.map((category, c) => (
              <tr key={c}>
                <th>
                  <span className={styles.head}>
                    <input
                      aria-label={`Category ${c + 1}`}
                      value={category}
                      onChange={(event) =>
                        setData({
                          ...data,
                          categories: data.categories.map((each, index) =>
                            index === c ? event.target.value : each,
                          ),
                        })
                      }
                    />
                    <button
                      type="button"
                      aria-label={`Remove ${category}`}
                      title="Remove this row"
                      disabled={data.categories.length <= 1}
                      onClick={() => setData(removeRow(data, c))}
                    >
                      <X size={12} />
                    </button>
                  </span>
                </th>
                {data.series.map((series, s) => (
                  <td key={s}>
                    <input
                      aria-label={`${series.name}, ${category}`}
                      inputMode="decimal"
                      value={series.values[c] ?? ''}
                      onChange={(event) => setValue(s, c, event.target.value)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Dialog>
  );
}
