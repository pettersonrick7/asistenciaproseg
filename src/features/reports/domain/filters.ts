export const REPORT_PAGE_SIZE = 50;
export const MAX_REPORT_DAYS = 31;

export type ReportKey = "attendance" | "incidents" | "payroll" | "variations";

export type SearchParamValue = string | string[] | undefined;
export type SearchParamsRecord = Record<string, SearchParamValue>;

export type AttendanceReportFilters = {
  from: string;
  to: string;
  employeeId: string | null;
  positionId: string | null;
  siteId: string | null;
  status: string;
  page: number;
};

export type IncidentReportFilters = {
  from: string;
  to: string;
  type: string;
  status: string;
  siteId: string | null;
  supervisorId: string | null;
  page: number;
};

export type PayrollReportFilters = {
  snapshotId: string | null;
  employeeId: string | null;
  siteId: string | null;
  positionId: string | null;
  page: number;
};

export type VariationsReportFilters = {
  baselineSnapshotId: string | null;
  comparisonSnapshotId: string | null;
  employeeId: string | null;
  conceptCode: string | null;
  page: number;
};

export type ReportDateRange = {
  from: string;
  to: string;
  days: number;
  error: string | null;
};

export type PageResult<T> = {
  items: T[];
  total: number;
  page: number;
  pageCount: number;
  pageSize: number;
  hasPrevious: boolean;
  hasNext: boolean;
};

export function firstSearchValue(value: SearchParamValue): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export function parsePage(value: SearchParamValue): number {
  const parsed = Number(firstSearchValue(value) ?? "1");
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function operationalToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "America/Hermosillo",
  }).format(now);
}

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function parseReportDateRange(
  fromValue: SearchParamValue,
  toValue: SearchParamValue,
  now = new Date(),
): ReportDateRange {
  const today = operationalToday(now);
  const fallbackFrom = addDays(today, -6);
  const from = firstSearchValue(fromValue) ?? fallbackFrom;
  const to = firstSearchValue(toValue) ?? today;

  if (!isIsoDate(from) || !isIsoDate(to)) {
    return {
      from,
      to,
      days: 0,
      error: "Las fechas del reporte deben usar el formato AAAA-MM-DD.",
    };
  }
  if (from > to) {
    return {
      from,
      to,
      days: 0,
      error: "La fecha inicial no puede ser posterior a la fecha final.",
    };
  }
  const start = new Date(`${from}T12:00:00Z`);
  const end = new Date(`${to}T12:00:00Z`);
  const days = Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1;
  if (days > MAX_REPORT_DAYS) {
    return {
      from,
      to,
      days,
      error: `El rango está limitado a ${MAX_REPORT_DAYS} días por consulta.`,
    };
  }
  return { from, to, days, error: null };
}

export function parseAttendanceReportFilters(
  params: SearchParamsRecord,
  now = new Date(),
): AttendanceReportFilters {
  const range = parseReportDateRange(params.from, params.to, now);
  return {
    from: range.from,
    to: range.to,
    employeeId: firstSearchValue(params.employeeId) || null,
    positionId: firstSearchValue(params.positionId) || null,
    siteId: firstSearchValue(params.siteId) || null,
    status: firstSearchValue(params.status) || "all",
    page: parsePage(params.page),
  };
}

export function parseIncidentReportFilters(
  params: SearchParamsRecord,
  now = new Date(),
): IncidentReportFilters {
  const range = parseReportDateRange(params.from, params.to, now);
  return {
    from: range.from,
    to: range.to,
    type: firstSearchValue(params.type) || "all",
    status: firstSearchValue(params.status) || "all",
    siteId: firstSearchValue(params.siteId) || null,
    supervisorId: firstSearchValue(params.supervisorId) || null,
    page: parsePage(params.page),
  };
}

export function parsePayrollReportFilters(
  params: SearchParamsRecord,
): PayrollReportFilters {
  return {
    snapshotId: firstSearchValue(params.snapshotId) || null,
    employeeId: firstSearchValue(params.employeeId) || null,
    siteId: firstSearchValue(params.siteId) || null,
    positionId: firstSearchValue(params.positionId) || null,
    page: parsePage(params.page),
  };
}

export function parseVariationsReportFilters(
  params: SearchParamsRecord,
): VariationsReportFilters {
  return {
    baselineSnapshotId: firstSearchValue(params.baselineSnapshotId) || null,
    comparisonSnapshotId: firstSearchValue(params.comparisonSnapshotId) || null,
    employeeId: firstSearchValue(params.employeeId) || null,
    conceptCode: firstSearchValue(params.conceptCode) || null,
    page: parsePage(params.page),
  };
}

export function parseReportKey(value: SearchParamValue): ReportKey {
  const report = firstSearchValue(value);
  if (
    report === "attendance" ||
    report === "incidents" ||
    report === "payroll" ||
    report === "variations"
  ) {
    return report;
  }
  return "attendance";
}

export function paginate<T>(
  items: T[],
  page: number,
  pageSize = REPORT_PAGE_SIZE,
): PageResult<T> {
  const safeSize = Math.max(1, Math.floor(pageSize));
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / safeSize));
  const safePage = Math.max(1, Math.floor(page));
  const offset = (safePage - 1) * safeSize;
  return {
    items: items.slice(offset, offset + safeSize),
    total,
    page: safePage,
    pageCount,
    pageSize: safeSize,
    hasPrevious: safePage > 1,
    hasNext: safePage < pageCount,
  };
}

export function reportDateList(from: string, to: string): string[] {
  if (!isIsoDate(from) || !isIsoDate(to) || from > to) return [];
  const dates: string[] = [];
  let current = from;
  while (current <= to) {
    dates.push(current);
    current = addDays(current, 1);
  }
  return dates;
}
