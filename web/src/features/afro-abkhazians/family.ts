import type { Person } from '../model';

/** Generation is one-based. Co-parents without ancestry share their partner's row. */
export function familyRows(people: Person[]): Person[][] {
  const byId = new Map(people.map(p => [p.id, p]));
  const partners = new Map<string, Set<string>>();
  for (const child of people) for (const id of child.parents ?? []) {
    const peers = partners.get(id) ?? new Set<string>();
    for (const other of child.parents ?? []) if (other !== id) peers.add(other);
    partners.set(id, peers);
  }
  const levels = new Map<string, number>();
  const level = (p: Person): number => {
    if (levels.has(p.id)) return levels.get(p.id)!;
    const ancestors = p.parents ?? [];
    const anchoredPartner = [...(partners.get(p.id) ?? [])].map(id => byId.get(id)!)
      .find(other => other.parents?.length || other.generation !== undefined);
    const n = ancestors.length ? Math.max(...ancestors.map(id => level(byId.get(id)!))) + 1
      : p.generation ?? (anchoredPartner ? level(anchoredPartner) : 1);
    levels.set(p.id, n);
    return n;
  };
  people.forEach(level);
  const rows = Array.from({ length: Math.max(0, ...levels.values()) }, () => [] as Person[]);
  const placed = new Set<string>();
  const place = (p: Person) => {
    if (placed.has(p.id)) return;
    placed.add(p.id);
    rows[level(p) - 1].push(p);
    for (const id of partners.get(p.id) ?? []) {
      const spouse = byId.get(id)!;
      if (!spouse.parents?.length && level(spouse) === level(p)) place(spouse);
    }
  };
  people.forEach(place);
  return rows;
}
