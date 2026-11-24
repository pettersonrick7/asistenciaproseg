import { PageHeader } from "@/components/shell/page-header";
import { SectionTabs } from "@/components/shell/section-tabs";

export default function SchedulesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const tabs = [
    { href: "/admin/schedules", label: "Horarios recurrentes", exact: true },
    { href: "/admin/schedules/templates", label: "Plantillas" },
    { href: "/admin/schedules/exceptions", label: "Excepciones y descansos" },
    { href: "/admin/schedules/holidays", label: "Días feriados" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gestión de tiempos y turnos"
        description="Configuración de horarios laborales, descansos por fecha y calendario de feriados oficiales."
      />
      <SectionTabs tabs={tabs} />
      {children}
    </div>
  );
}
