/** Small helpers for page titles and meta descriptions. */

/** "RaidBoss" → "Raid Boss". */
export function humanize(value: string | null | undefined): string {
  return (value ?? "").replace(/([a-z])([A-Z])/g, "$1 $2");
}

/** "1 NPC", "12 NPCs". */
export function count(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
}

/** Joins non-empty parts: "a, b and c". */
export function list(parts: Array<string | null | false | undefined>): string {
  const p = parts.filter((x): x is string => !!x);
  return p.length <= 1 ? (p[0] ?? "") : `${p.slice(0, -1).join(", ")} and ${p[p.length - 1]}`;
}
