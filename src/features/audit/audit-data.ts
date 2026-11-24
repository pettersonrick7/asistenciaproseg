import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { AppRole, AuditLog } from "@/types/database";

export const AUDIT_PAGE_SIZE = 40;

export type AuditFilters = {
  date: string;
  actor: string;
  action: string;
  entity: string;
  page: number;
};

export type AuditActor = {
  id: string;
  full_name: string;
  role: AppRole;
  active: boolean;
};

export type AuditEntry = Pick<
  AuditLog,
  | "id"
  | "actor_id"
  | "action"
  | "entity_table"
  | "entity_id"
  | "created_at"
>;

export type AuditSnapshot = {
  entries: AuditEntry[];
  actors: AuditActor[];
  total: number;
  page: number;
  pageCount: number;
  error: string | null;
};

export type RawAuditSearchParams = {
  date?: string | string[];
  actor?: string | string[];
  action?: string | string[];
  entity?: string | string[];
  page?: string | string[];
};

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function firstValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

function isValidDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function nextDate(date: string): string {
  const parsed = new Date(`${date}T12:00:00.000Z`);
  parsed.setUTCDate(parsed.getUTCDate() + 1);
  return parsed.toISOString().slice(0, 10);
}

function operationalDayBoundary(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const utcGuess = Date.UTC(year, month - 1, day);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Hermosillo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(utcGuess));

  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)]),
  );
  const renderedAsUtc = Date.UTC(
    values.year,
    values.month - 1,
    values.day,
    values.hour,
    values.minute,
    values.second,
  );
  const offset = renderedAsUtc - utcGuess;

  return new Date(utcGuess - offset).toISOString();
}

export function parseAuditFilters(params: RawAuditSearchParams): AuditFilters {
  const rawDate = firstValue(params.date).trim();
  const rawActor = firstValue(params.actor).trim();
  const rawAction = firstValue(params.action).trim();
  const rawEntity = firstValue(params.entity).trim();
  const rawPage = Number.parseInt(firstValue(params.page), 10);

  return {
    date: isValidDate(rawDate) ? rawDate : "",
    actor:
      rawActor === "system" || UUID_PATTERN.test(rawActor) ? rawActor : "",
    action: rawAction.slice(0, 120),
    entity: rawEntity.slice(0, 120),
    page:
      Number.isSafeInteger(rawPage) && rawPage > 0 ? Math.min(rawPage, 100_000) : 1,
  };
}

export async function getAuditSnapshot(
  filters: AuditFilters,
): Promise<AuditSnapshot> {
  const supabase = await createClient();

  const buildEntriesQuery = () => {
    let query = supabase
      .from("audit_logs")
      .select("id, actor_id, action, entity_table, entity_id, created_at", {
        count: "exact",
      });

    if (filters.date) {
      query = query
        .gte("created_at", operationalDayBoundary(filters.date))
        .lt("created_at", operationalDayBoundary(nextDate(filters.date)));
    }

    if (filters.actor === "system") {
      query = query.is("actor_id", null);
    } else if (filters.actor) {
      query = query.eq("actor_id", filters.actor);
    }

    if (filters.action) {
      query = query.eq("action", filters.action);
    }

    if (filters.entity) {
      query = query.eq("entity_table", filters.entity);
    }

    return query;
  };

  const start = (filters.page - 1) * AUDIT_PAGE_SIZE;
  const end = start + AUDIT_PAGE_SIZE - 1;

  const [profilesResult, initialEntriesResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, role, active")
      .order("full_name"),
    buildEntriesQuery()
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(start, end),
  ]);

  if (initialEntriesResult.error) {
    console.error("No se pudo cargar la bitácora de auditoría", {
      code: initialEntriesResult.error.code,
    });

    return {
      entries: [],
      actors: [],
      total: 0,
      page: 1,
      pageCount: 0,
      error: "No se pudo cargar la bitácora. Intenta de nuevo.",
    };
  }

  const total = initialEntriesResult.count ?? initialEntriesResult.data.length;
  const pageCount = Math.ceil(total / AUDIT_PAGE_SIZE);
  const page = total === 0 ? 1 : Math.min(filters.page, Math.max(pageCount, 1));
  let entries = initialEntriesResult.data;

  if (page !== filters.page && pageCount > 0) {
    const correctedStart = (page - 1) * AUDIT_PAGE_SIZE;
    const correctedEnd = correctedStart + AUDIT_PAGE_SIZE - 1;
    const correctedResult = await buildEntriesQuery()
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(correctedStart, correctedEnd);

    if (!correctedResult.error) {
      entries = correctedResult.data;
    }
  }

  if (profilesResult.error) {
    console.error("No se pudieron cargar los perfiles de auditoría", {
      code: profilesResult.error.code,
    });
  }

  return {
    entries,
    actors: profilesResult.data ?? [],
    total,
    page,
    pageCount,
    error: null,
  };
}
