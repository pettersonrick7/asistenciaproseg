// Canonical weekday conversion: ISO (Monday=1, Sunday=7) for payroll domain.
// Existing attendance uses JS (Sunday=0, Monday=1, ..., Saturday=6).

export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export function toIsoWeekday(jsDay: number): IsoWeekday {
  return (jsDay === 0 ? 7 : jsDay) as IsoWeekday;
}

export function toJsWeekday(isoDay: IsoWeekday): number {
  return isoDay === 7 ? 0 : isoDay;
}

export function isoWeekdayLabel(isoDay: IsoWeekday): string {
  const labels: Record<IsoWeekday, string> = {
    1: "Lunes",
    2: "Martes",
    3: "Miércoles",
    4: "Jueves",
    5: "Viernes",
    6: "Sábado",
    7: "Domingo",
  };
  return labels[isoDay];
}