type Row = { id: string; fields?: string[] };

export function filterReview<T extends Row>(groups: { title: string; rows: T[] }[], field: string, selected: ReadonlySet<string>) {
  const fields = [...new Set(groups.flatMap(g => g.rows.flatMap(row => row.fields ?? [])))].sort((a,b) => a.localeCompare(b, "fr"));
  const visible = groups.map(group => ({ ...group, rows: group.rows.filter(row => !field || row.fields?.includes(field)) }));
  const shown = new Set(visible.flatMap(group => group.rows.map(row => row.id)));
  const hiddenCount = [...selected].filter(id => !shown.has(id)).length;
  return { fields, visible, hiddenCount };
}
