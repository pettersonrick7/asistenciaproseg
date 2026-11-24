import { PageHeader } from "@/components/shell/page-header";
import { SectionTabs } from "@/components/shell/section-tabs";

export default function AssignmentsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const tabs = [
    { href: "/admin/assignments", label: "Estaciones por empleado", exact: true },
    { href: "/admin/assignments/teams", label: "Equipos de supervisión" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Asignaciones operativas"
        description="Autorización de estaciones de trabajo para checada y conformación de equipos de supervisión."
      />
      <SectionTabs tabs={tabs} />
      {children}
    </div>
  );
}
