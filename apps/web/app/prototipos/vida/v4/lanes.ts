export type Interval = { start: number; end: number };

export type LaneLayout = { lane: number; lanes: number };

export function assignLanes(items: Interval[]): LaneLayout[] {
  const layouts: LaneLayout[] = items.map(() => ({ lane: 0, lanes: 1 }));
  const groups: number[][] = [];
  const seen = new Set<number>();

  for (let i = 0; i < items.length; i += 1) {
    if (seen.has(i)) continue;
    const cluster = [i];
    seen.add(i);
    for (let added = 0; added < cluster.length; added += 1) {
      const current = cluster[added];
      for (let j = 0; j < items.length; j += 1) {
        if (seen.has(j)) continue;
        if (!overlaps(items[current], items[j])) continue;
        seen.add(j);
        cluster.push(j);
      }
    }
    groups.push(cluster);
  }

  for (const cluster of groups) {
    const ordered = [...cluster].sort((a, b) => items[a].start - items[b].start || items[a].end - items[b].end);
    const ends: number[] = [];
    const laneOf: Record<number, number> = {};
    for (const index of ordered) {
      const item = items[index];
      let lane = ends.findIndex((end) => end <= item.start);
      if (lane === -1) {
        lane = ends.length;
        ends.push(item.end);
      } else {
        ends[lane] = item.end;
      }
      laneOf[index] = lane;
    }
    const lanes = Math.max(1, ends.length);
    for (const index of cluster) {
      layouts[index] = { lane: laneOf[index] ?? 0, lanes };
    }
  }

  return layouts;
}

function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}
