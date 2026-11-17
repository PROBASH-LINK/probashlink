type Page<T> = { data: T[] | null; error: unknown; count: number | null };

/** A partial or changing financial list is unavailable, never a zero balance. */
export async function readAllFinanceRows<T extends {id: string | number}>(
  readPage: (from: number, to: number) => PromiseLike<Page<T>>,
): Promise<T[]> {
  const rows: T[] = [];
  let total: number | undefined;
  const ids = new Set<string>();
  do {
    const page = await readPage(rows.length, rows.length + 499);
    if (page.error || !Array.isArray(page.data) || !Number.isSafeInteger(page.count) ||
        page.count! < 0 || page.count! > 100000 ||
        (total !== undefined && page.count !== total)) throw Error('FINANCE_LIST_UNAVAILABLE');
    total = page.count!;
    if (!page.data.length && rows.length < total) throw Error('FINANCE_LIST_INCOMPLETE');
    for (const row of page.data) {
      const id = String(row.id ?? '');
      if (!id || ids.has(id)) throw Error('FINANCE_LIST_CHANGED');
      ids.add(id);
      rows.push(row);
    }
    if (rows.length > total) throw Error('FINANCE_LIST_CHANGED');
  } while (rows.length < total);
  return rows;
}
