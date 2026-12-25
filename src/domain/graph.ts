export type Edge = [string, string];
export type Adj = Map<string, Set<string>>;
export function adjacency(keys: string[], edges: Edge[], reverse = false) {
  const map: Adj = new Map(keys.map((k) => [k, new Set<string>()]));
  for (const [a, b] of edges) {
    const [u, v] = reverse ? [b, a] : [a, b];
    if (map.has(v)) map.get(u)?.add(v);
  }
  return map;
}
export function downstream(adj: Adj, key: string) {
  const seen = new Set([key]),
    queue = [key];
  for (const v of queue)
    for (const w of adj.get(v) ?? [])
      if (!seen.has(w)) {
        seen.add(w);
        queue.push(w);
      }
  seen.delete(key);
  return [...seen];
}
export function components(adj: Adj) {
  const index = new Map<string, number>(),
    low = new Map<string, number>(),
    stack: string[] = [],
    active = new Set<string>(),
    cycles: string[][] = [],
    order: string[] = [];
  function visit(v: string) {
    index.set(v, index.size);
    low.set(v, index.get(v)!);
    active.add(v);
    stack.push(v);
    for (const w of adj.get(v)!) {
      if (!index.has(w)) {
        visit(w);
        low.set(v, Math.min(low.get(v)!, low.get(w)!));
      } else if (active.has(w))
        low.set(v, Math.min(low.get(v)!, index.get(w)!));
    }
    order.push(v);
    if (low.get(v) !== index.get(v)) return;
    const members: string[] = [];
    let w: string;
    do {
      w = stack.pop()!;
      active.delete(w);
      members.push(w);
    } while (w !== v);
    if (members.length > 1 || adj.get(v)?.has(v)) cycles.push(members.sort());
  }
  for (const k of adj.keys()) if (!index.has(k)) visit(k);
  return { cycles, order: order.reverse() };
}
export function critical(
  adj: Adj,
  order: string[],
  seconds: Map<string, number | null>,
) {
  const timed = order.every((k) => seconds.get(k) != null);
  const distance = new Map<string, number>(),
    previous = new Map<string, string>();
  let end = "",
    value = -1;
  for (const k of order) {
    const total = (distance.get(k) ?? 0) + (timed ? seconds.get(k)! : 1);
    if (total > value) {
      value = total;
      end = k;
    }
    for (const next of adj.get(k)!)
      if (total > (distance.get(next) ?? -1)) {
        distance.set(next, total);
        previous.set(next, k);
      }
  }
  const keys: string[] = [];
  while (end) {
    keys.push(end);
    end = previous.get(end) ?? "";
  }
  return {
    keys: keys.reverse(),
    value: Math.max(0, value),
    unit: timed ? "seconds" : "tasks",
  };
}
