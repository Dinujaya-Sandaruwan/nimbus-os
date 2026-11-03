/** A book's title and author, read without loading the whole file. */
import { collapseSpace } from './markup';
import { readEncryption, readPackage } from './opf';
import { EpubZip, type ZipSource } from './zip';

export interface EpubMetadata {
  title: string;
  author: string;
  language: string;
  /** Encrypted with DRM, so it can't be read here. */
  locked: boolean;
}

export async function readEpubMetadata(source: ZipSource): Promise<EpubMetadata> {
  const zip = await EpubZip.open(source);
  let locked = false;
  await readEncryption(zip).catch(() => {
    locked = true;
  });
  const info = await readPackage(zip);
  return {
    title: collapseSpace(info.title),
    author: info.authors.join(', '),
    language: info.language,
    locked,
  };
}
