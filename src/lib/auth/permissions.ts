import type { AppRole } from "@/types/database";

export function isAdminRole(role: AppRole): boolean {
  return role === "admin";
}

export function isRhRole(role: AppRole): boolean {
  return role === "rh";
}

export function canManageEmployees(role: AppRole): boolean {
  return role === "admin" || role === "rh";
}

export function canManageGlobalConfig(role: AppRole): boolean {
  return role === "admin";
}

export function canApproveAdjustments(role: AppRole): boolean {
  return role === "admin" || role === "rh";
}

export function canAccessAdminArea(role: AppRole): boolean {
  return role === "admin" || role === "rh";
}

export function canAccessSupervisorArea(role: AppRole): boolean {
  return role === "admin" || role === "rh" || role === "supervisor";
}

export function canAccessPayrollArtifacts(role: AppRole): boolean {
  return role === "admin" || role === "rh";
}

export function canAccessAttendanceReports(role: AppRole): boolean {
  return role === "admin" || role === "rh" || role === "supervisor";
}

export function homePathForRole(role: AppRole): string {
  if (canAccessAdminArea(role)) {
    return "/admin";
  }

  if (role === "supervisor") {
    return "/supervisor/team";
  }

  return "/clock";
}

export type NavIcon =
  | "layout-dashboard"
  | "users"
  | "link"
  | "map-pin"
  | "calendar-clock"
  | "clock"
  | "history"
  | "clipboard-check"
  | "triangle-alert"
  | "shield-check"
  | "wallet"
  | "file-chart-column";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  match?: string[];
};

export type NavGroup = {
  label?: string;
  items: NavItem[];
};

export const ADMIN_ROLES: AppRole[] = ["admin", "rh"];
export const SUPERVISION_ROLES: AppRole[] = ["admin", "rh", "supervisor"];

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Administrador",
  rh: "Recursos Humanos",
  supervisor: "Supervisor",
  employee: "Empleado",
};

export const PERSONAL_LINKS: NavItem[] = [
  { href: "/clock", label: "Mi checada", icon: "clock" },
  { href: "/history", label: "Mi historial", icon: "history" },
];

export function navigationForRole(role: AppRole): NavGroup[] {
  if (canAccessAdminArea(role)) {
    return [
      {
        items: [
          { href: "/admin", label: "Resumen Ejecutivo", icon: "layout-dashboard" },
        ],
      },
      {
        label: "Operaciones",
        items: [
          { href: "/admin/attendance", label: "Asistencia en Vivo", icon: "clock" },
          { href: "/admin/reports", label: "Reportes y Recibos", icon: "file-chart-column" },
        ],
      },
      {
        label: "Nómina y RH",
        items: [
          { href: "/admin/payroll/weeks", label: "Periodos de Nómina", icon: "calendar-clock", match: ["/admin/payroll/weeks"] },
          { href: "/admin/payroll/employees", label: "Empleados de Nómina", icon: "users", match: ["/admin/payroll/employees"] },
          { href: "/admin/payroll/positions", label: "Puestos y Salarios", icon: "shield-check" },
          { href: "/admin/payroll/parameters", label: "Parámetros LFT", icon: "wallet" },
        ],
      },
      {
        label: "Configuración",
        items: [
          {
            href: "/admin/schedules",
            label: "Horarios y Turnos",
            icon: "calendar-clock",
            match: [
              "/admin/schedules",
              "/admin/schedules/exceptions",
              "/admin/schedules/holidays",
              "/admin/schedule-exceptions",
              "/admin/holidays",
            ],
          },
          { href: "/admin/sites", label: "Estaciones y Geocercas", icon: "map-pin", match: ["/admin/sites"] },
        ],
      },
      {
        label: "Sistema",
        items: [
          ...(role === "admin"
            ? [
                {
                  href: "/admin/employees",
                  label: "Usuarios y Acceso",
                  icon: "shield-check" as const,
                },
              ]
            : []),
          { href: "/admin/assignments", label: "Asignaciones", icon: "link" },
          { href: "/admin/audit", label: "Bitácora de Auditoría", icon: "history" },
        ],
      },
    ];
  }

  if (role === "supervisor") {
    return [
      {
        label: "Supervisión",
        items: [
          { href: "/supervisor/team", label: "Equipo", icon: "users" },
          { href: "/supervisor/review", label: "Revisión", icon: "clipboard-check" },
          { href: "/supervisor/incidents", label: "Incidencias", icon: "triangle-alert" },
          { href: "/supervisor/reports", label: "Reportes del equipo", icon: "file-chart-column" },
        ],
      },
    ];
  }

  return [
    {
      items: [
        { href: "/clock", label: "Checar", icon: "clock" },
        { href: "/history", label: "Historial", icon: "history" },
        { href: "/incidents", label: "Incidencias", icon: "triangle-alert" },
      ],
    },
  ];
}

export function isAppRole(value: unknown): value is AppRole {
  return (
    value === "admin" ||
    value === "rh" ||
    value === "supervisor" ||
    value === "employee"
  );
}
