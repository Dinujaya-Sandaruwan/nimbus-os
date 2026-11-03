import { describe, expect, it } from 'vitest';

import { folderImageFor } from './folder-images';

describe('folderImageFor', () => {
  it('has a picture for the folder itself and each of the folders in it', () => {
    expect(folderImageFor('/home/dinujaya/Development Tools')).toContain('root');
    for (const name of ['Android-JAVA', 'assembly', 'Kotlin', 'Spring Boot', 'Swift', 'React']) {
      expect(folderImageFor(`/home/dinujaya/Development Tools/${name}`)).toBeTruthy();
    }
  });

  it('leaves every other folder alone', () => {
    expect(folderImageFor('/home/dinujaya/Development Tools/React/Caissa')).toBeUndefined();
    expect(folderImageFor('/home/dinujaya/Development Tools/Android')).toBeUndefined();
    expect(folderImageFor('/home/dinujaya/React')).toBeUndefined();
    expect(folderImageFor('/tmp/Development Tools/React')).toBeUndefined();
  });

  it("doesn't mistake a name inherited from Object for a folder", () => {
    expect(folderImageFor('/home/dinujaya/Development Tools/constructor')).toBeUndefined();
  });
});
