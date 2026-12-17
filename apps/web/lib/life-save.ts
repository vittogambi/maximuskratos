/**
 * Close rules for an occurrence editor.
 * A known error, or a read that does not show the write, keeps the draft open.
 * The same command key is only reused when the body is unchanged.
 */

export type SaveRead = 'confirmed' | 'absent' | 'unread';

export function editorAfterAttempt(read: SaveRead, failed: boolean): 'close' | 'keep' {
  if (failed) return 'keep';
  if (read === 'confirmed') return 'close';
  return 'keep';
}

export function commandKeyForAttempt(previous: string | null, bodyChanged: boolean, nextKey: string): string {
  if (previous && !bodyChanged) return previous;
  return nextKey;
}
