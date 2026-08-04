import { describe, expect, it } from 'vitest';
import {
  buildTree,
  depthOf,
  descendantIdsOf,
  subtreeHeightOf,
  type FolderNodeInput,
} from './folder-tree';

const folder = (id: string, name: string, parentId: string | null = null): FolderNodeInput => ({
  id,
  name,
  parentId,
});

/**
 *   work
 *     demos
 *       q3
 *   archive
 */
const FOREST: FolderNodeInput[] = [
  folder('work', 'Work'),
  folder('demos', 'Demos', 'work'),
  folder('q3', 'Q3', 'demos'),
  folder('archive', 'Archive'),
];

const byId = new Map(FOREST.map((row) => [row.id, row]));

describe('buildTree', () => {
  it('nests by parent and numbers the levels from one', () => {
    const roots = buildTree(FOREST);

    expect(roots.map((r) => r.name)).toEqual(['Archive', 'Work']);
    const work = roots.find((r) => r.name === 'Work');
    expect(work?.depth).toBe(1);
    expect(work?.children[0].depth).toBe(2);
    expect(work?.children[0].children[0].depth).toBe(3);
  });

  it('sorts siblings by name at every level, case- and number-aware', () => {
    const roots = buildTree([
      folder('a', 'zebra'),
      folder('b', 'Apple'),
      folder('c', 'item 10'),
      folder('d', 'item 2'),
    ]);

    expect(roots.map((r) => r.name)).toEqual(['Apple', 'item 2', 'item 10', 'zebra']);
  });

  /**
   * The count next to a folder is what clicking it opens. Rolling children's
   * videos up would put a "3" beside a folder that opens onto an empty grid.
   */
  it('counts only the videos filed directly in each folder', () => {
    const roots = buildTree(FOREST, new Map([['work', 2]]));

    const work = roots.find((r) => r.name === 'Work');
    expect(work?.videoCount).toBe(2);
    expect(work?.children[0].videoCount).toBe(0);
  });

  /**
   * A partial read is the only way this happens, and losing a folder from the
   * sidebar entirely is a worse answer than showing it at the top level.
   */
  it('keeps an orphan as a root rather than dropping it', () => {
    const roots = buildTree([folder('lost', 'Lost', 'gone')]);

    expect(roots.map((r) => r.name)).toEqual(['Lost']);
  });

  /** A cycle is already-broken data; looping forever is a worse way to find out. */
  it('terminates on a cycle instead of recursing forever', () => {
    const roots = buildTree([folder('a', 'A', 'b'), folder('b', 'B', 'a')]);

    expect(roots).toEqual([]);
  });
});

describe('depthOf', () => {
  it('counts the folder itself, and calls the root zero', () => {
    expect(depthOf(null, byId)).toBe(0);
    expect(depthOf('work', byId)).toBe(1);
    expect(depthOf('q3', byId)).toBe(3);
  });

  it('stops on a cycle', () => {
    const cyclic = new Map([
      ['a', folder('a', 'A', 'b')],
      ['b', folder('b', 'B', 'a')],
    ]);

    expect(depthOf('a', cyclic)).toBe(2);
  });
});

describe('descendantIdsOf', () => {
  it('collects the whole subtree, excluding the folder itself', () => {
    expect(descendantIdsOf('work', FOREST)).toEqual(new Set(['demos', 'q3']));
    expect(descendantIdsOf('q3', FOREST)).toEqual(new Set());
  });
});

describe('subtreeHeightOf', () => {
  /**
   * The half of the depth rule that is easy to miss: moving a folder brings its
   * children, so a two-level subtree dropped at depth 2 lands grandchildren at
   * depth 4 without the moved folder itself ever exceeding the cap.
   */
  it('measures the levels a move would carry with it', () => {
    expect(subtreeHeightOf('work', FOREST)).toBe(3);
    expect(subtreeHeightOf('demos', FOREST)).toBe(2);
    expect(subtreeHeightOf('archive', FOREST)).toBe(1);
  });
});
