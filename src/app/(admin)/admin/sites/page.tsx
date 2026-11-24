import Link from "next/link";
import { AlertCircle, MapPin } from "lucide-react";

import { Badge } from "@/components/ui/badge";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/shell/page-header";
import { SiteActiveForm } from "@/features/sites/site-active-form";
import { SiteForm } from "@/features/sites/site-form";
import { requireRole } from "@/lib/auth/guards";
import { ADMIN_ROLES } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

export default async function WorkSitesPage() {
  await requireRole(ADMIN_ROLES);
  const supabase = await createClient();
  const { data: sites, error } = await supabase
    .from("work_sites")
    .select("*")
    .order("name");

  const rows = sites ?? [];
  const activeCount = rows.filter((site) => site.active).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Estaciones"
        description="Ubicación, radio de geocerca y estado de cada estación de trabajo."
        actions={
          <div className="flex flex-wrap gap-2">
            <Badge tone="neutral">{rows.length} estaciones</Badge>
            <Badge tone="success">{activeCount} activas</Badge>
          </div>
        }
      />

      {error ? (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--destructive)]/30 bg-[var(--destructive)]/10 p-3 text-xs text-[var(--destructive)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>No se pudieron cargar las estaciones. Recarga la página.</span>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="order-2 lg:order-1">
          <CardHeader>
            <CardTitle>Estaciones registradas</CardTitle>
            <CardDescription>
              Calibra el radio con pruebas reales en distintos teléfonos antes
              de usarlo en operación.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {rows.length === 0 ? (
              <EmptyState
                icon={MapPin}
                title="Sin estaciones registradas"
                description="Todavía no hay estaciones. Crea la primera con el formulario."
              />
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {rows.map((site) => (
                  <li
                    key={site.id}
                    className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold">{site.name}</p>
                        <Badge tone={site.active ? "success" : "neutral"}>
                          {site.active ? "Activa" : "Inactiva"}
                        </Badge>
                      </div>
                      <p className="font-mono text-xs text-[var(--muted-foreground)]">
                        {site.lat.toFixed(6)}, {site.lng.toFixed(6)} · radio{" "}
                        {site.radius_m} m
                      </p>
                      <Link
                        href={`/admin/sites/${site.id}`}
                        className="inline-block text-xs font-medium text-[var(--primary)] hover:underline pt-1"
                      >
                        Editar ubicación y mapa →
                      </Link>
                    </div>
                    <SiteActiveForm siteId={site.id} active={site.active} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="order-1 lg:order-2 h-fit">
          <CardHeader>
            <CardTitle>Nueva estación</CardTitle>
            <CardDescription>
              Apunta en el mapa o usa tu ubicación actual.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <SiteForm mode="create" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
