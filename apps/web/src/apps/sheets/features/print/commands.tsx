import { createElement } from 'react';

import { showSaveDialog } from '@/stores/file-dialogs';
import { fs } from '@/system/fs';
import { dirname, join } from '@/system/fs/paths';

import type { SheetsStore } from '../../shared/store/store';

import { printJob, type JobPage, type PrintWhat } from './job';
import { PrintedPage, type PrintRegion } from './PrintedPage';
import { pagesPdf, printThroughBrowser, type PageToDraw } from './render';

/** File > Print and File > Export's commands, on the window's workbook. */

/** A page of the job as the element that draws it. */
export function drawing(
  store: SheetsStore,
  job: readonly JobPage[],
  region: PrintRegion,
  total = job.length,
): PageToDraw[] {
  const date = new Date();
  const { name, path } = store.getState();
  const folder = path ? dirname(path) : '';
  return job.map((item) => ({
    paper: item.from.pages.paper,
    element: createElement(PrintedPage, {
      item,
      total,
      file: name,
      folder,
      date,
      region,
    }),
  }));
}

export async function printWorkbook(
  store: SheetsStore,
  what: PrintWhat,
  region: PrintRegion,
  progress: (done: number, count: number) => void,
): Promise<void> {
  const job = printJob(store, what);
  await printThroughBrowser(drawing(store, job, region), store.getState().name, (done) =>
    progress(done, job.length),
  );
}

/** A name ending in `.pdf`, in place of the workbook's own extension. */
export const withPdf = (name: string): string =>
  /\.pdf$/i.test(name) ? name : `${name.replace(/\.[^./]+$/, '')}.pdf`;

/** Asks where to save a PDF and saves it there; its path, or null when cancelled. */
export async function exportPdf(
  store: SheetsStore,
  windowId: string,
  what: PrintWhat,
  region: PrintRegion,
  progress: (done: number, count: number) => void,
): Promise<string | null> {
  const { path, name } = store.getState();
  const target = await showSaveDialog({
    windowId,
    directory: path ? dirname(path) : join(fs.home(), 'Documents'),
    defaultName: withPdf(name),
    title: 'Publish as PDF',
  });
  if (!target) return null;
  const job = printJob(store, what);
  const bytes = await pagesPdf(
    drawing(store, job, region),
    { title: name.replace(/\.[^./]+$/, ''), created: new Date() },
    (done) => progress(done, job.length),
  );
  const file = withPdf(target);
  await fs.write(file, bytes);
  return file;
}
