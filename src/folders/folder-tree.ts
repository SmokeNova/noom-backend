/**
 * The adjacency-list arithmetic, as pure functions (§13.1).
 *
 * Every rule folders have — the depth cap, "you cannot move a folder into its
 * own descendant", "the subtree comes with it" — is a statement about the shape
 * of one graph, and none of them need a database to decide. Keeping them here
 * means the service does one query, hands the rows over, and the branch table
 * is testable without a Postgres, which is the same split `sharing/access-result.ts`
 * makes for the access model.
 */

export interface FolderNodeInput {
  id: string;
  parentId: string | null;
  name: string;
}

export interface FolderNode {
  id: string;
  parentId: string | null;
  name: string;
  /** 1 for a top-level folder, so it can be compared against `maxFolderDepth` directly. */
  depth: number;
  /** Videos filed **directly** here — not in its children. See `buildTree`. */
  videoCount: number;
  children: FolderNode[];
}

/**
 * Assembles the flat rows into a forest, ordered by name at every level.
 *
 * `videoCount` is deliberately *not* rolled up from descendants. A folder's
 * count is what the library shows next to it, and the library shows what
 * clicking it opens — which is that folder's own videos. A rolled-up number
 * would mean "3" next to a folder that opens onto an empty grid.
 *
 * A row whose `parentId` names a folder not in the input is treated as a root
 * rather than dropped. The only way that happens is a partial read, and losing a
 * user's folder from the sidebar is a worse answer than showing it in the wrong
 * place.
 */
export function buildTree(
  rows: FolderNodeInput[],
  videoCounts: ReadonlyMap<string, number> = new Map(),
): FolderNode[] {
  const nodes = new Map<string, FolderNode>();
  for (const row of rows) {
    nodes.set(row.id, {
      id: row.id,
      parentId: row.parentId,
      name: row.name,
      depth: 1,
      videoCount: videoCounts.get(row.id) ?? 0,
      children: [],
    });
  }

  const roots: FolderNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }

  // Depth is assigned by walking down rather than up: a cycle in the data would
  // make an upward walk loop forever, and this one simply never reaches it.
  const assign = (node: FolderNode, depth: number): void => {
    node.depth = depth;
    node.children.sort(byName);
    for (const child of node.children) assign(child, depth + 1);
  };

  roots.sort(byName);
  for (const root of roots) assign(root, 1);

  return roots;
}

function byName(a: FolderNode, b: FolderNode): number {
  return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
}

/**
 * How deep `folderId` sits, counting itself. `null` — the root — is 0, so a
 * folder created directly under it is 1.
 *
 * Walks upward with a visited set, because a cycle here is a database that has
 * already gone wrong and an infinite loop is a much worse way to find out.
 */
export function depthOf(
  folderId: string | null,
  byId: ReadonlyMap<string, FolderNodeInput>,
): number {
  let depth = 0;
  let current = folderId;
  const seen = new Set<string>();

  while (current) {
    if (seen.has(current)) break;
    seen.add(current);
    depth += 1;
    current = byId.get(current)?.parentId ?? null;
  }

  return depth;
}

/** Every folder below `folderId`, excluding it. */
export function descendantIdsOf(folderId: string, rows: readonly FolderNodeInput[]): Set<string> {
  const childrenOf = new Map<string, string[]>();
  for (const row of rows) {
    if (!row.parentId) continue;
    const list = childrenOf.get(row.parentId) ?? [];
    list.push(row.id);
    childrenOf.set(row.parentId, list);
  }

  const out = new Set<string>();
  const queue = [...(childrenOf.get(folderId) ?? [])];
  while (queue.length > 0) {
    const id = queue.pop();
    if (!id || out.has(id)) continue;
    out.add(id);
    queue.push(...(childrenOf.get(id) ?? []));
  }

  return out;
}

/**
 * How many levels the subtree rooted at `folderId` occupies, counting itself —
 * 1 for a leaf.
 *
 * This is the half of the depth check that is easy to forget. Moving a folder
 * validates the *destination's* depth, but the folder brings its children with
 * it: dropping a two-level subtree into a folder at depth 2 lands its
 * grandchildren at depth 4, past the cap, without the folder being moved ever
 * exceeding it itself.
 */
export function subtreeHeightOf(folderId: string, rows: readonly FolderNodeInput[]): number {
  const descendants = descendantIdsOf(folderId, rows);
  if (descendants.size === 0) return 1;

  const byId = new Map(rows.map((row) => [row.id, row]));
  const baseDepth = depthOf(folderId, byId);

  let deepest = baseDepth;
  for (const id of descendants) deepest = Math.max(deepest, depthOf(id, byId));

  return deepest - baseDepth + 1;
}
