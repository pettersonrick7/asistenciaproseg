import "server-only";

import type { PostgrestError } from "@supabase/supabase-js";

export class DataError extends Error {
  constructor(
    public readonly context: string,
    public readonly pg: PostgrestError | null,
  ) {
    super(`${context}: ${pg?.message ?? "no data returned"}`);
  }
}

export function must<T>(
  result: { data: T | null; error: PostgrestError | null },
  context: string,
): T {
  if (result.error) throw new DataError(context, result.error);
  if (result.data === null) throw new DataError(context, null);
  return result.data;
}

export async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{
    data: T[] | null;
    error: PostgrestError | null;
  }>,
  context: string,
  pageSize = 1000,
): Promise<T[]> {
  const output: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const page = must(await build(from, from + pageSize - 1), context);
    output.push(...page);
    if (page.length < pageSize) break;
  }
  return output;
}
