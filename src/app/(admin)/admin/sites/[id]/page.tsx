import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageHeader } from "@/components/shell/page-header";
import { SiteActiveForm } from "@/features/sites/site-active-form";
import { SiteForm } from "@/features/sites/site-form";
import { requireRole } from "@/lib/auth/guards";
import { ADMIN_ROLES } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function EditWorkSitePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole(ADMIN_ROLES);
  const { id } = await params;

  if (!UUID_PATTERN.test(id)) {
    notFound();
  }

  const supabase = await createClient();
  const { data: site } = await supabase
    .from("work_sites")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!site) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Editar estación: ${site.name}`}
        description="Ajusta el radio de tolerancia y el pin de geocerca en el mapa."
        actions={
          <div className="flex items-center gap-2">
            <Link
              href="/admin/sites"
              className={buttonStyles({ variant: "secondary", size: "sm" })}
            >
              <ArrowLeft className="h-4 w-4 mr-1" />
              Volver a estaciones
            </Link>
            <Badge tone={site.active ? "success" : "neutral"}>
              {site.active ? "Activa" : "Inactiva"}
            </Badge>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="order-2 lg:order-1">
          <CardHeader>
            <CardTitle>Ubicación y radio</CardTitle>
            <CardDescription>
              Los cambios aplican a las checadas posteriores. Los eventos ya
              registrados conservan su estación y distancia original.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <SiteForm mode="edit" site={site} />
          </CardContent>
        </Card>

        <Card className="order-1 lg:order-2 h-fit">
          <CardHeader>
            <CardTitle>Estado operativo</CardTitle>
            <CardDescription>
              Una estación inactiva no puede usarse en horarios nuevos ni checadas.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <SiteActiveForm siteId={site.id} active={site.active} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
