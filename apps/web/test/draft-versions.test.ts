import { describe, expect, it } from 'vitest';
import { incorporatedSides, versionContrast } from '../app/prototipos/vida/v4/draft-versions';

describe('draft version contrast', () => {
  it('names what each tab added without merging them', () => {
    const local = incorporatedSides([
      { name: 'Dormir', catalogKey: 'sleep', incorporation: 'INCORPORATED', role: 'rest' },
      { name: 'Trabajar', catalogKey: 'work', incorporation: 'INCORPORATED', role: 'life' },
    ]);
    const remote = incorporatedSides([
      { name: 'Dormir', catalogKey: 'sleep', incorporation: 'INCORPORATED', role: 'rest' },
      { name: 'Gimnasio', catalogKey: 'gym', incorporation: 'INCORPORATED', role: 'life' },
    ]);
    expect(versionContrast(local, remote)).toEqual({
      localOnly: ['Trabajar'],
      remoteOnly: ['Gimnasio'],
      comparable: true,
    });
  });
});
