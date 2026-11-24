import Link from "next/link";
import { Info } from "lucide-react";

import { buttonStyles } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageHeader } from "@/components/shell/page-header";
import { requireAuthenticatedProfile } from "@/lib/auth/guards";

export default async function IncidentsPage() {
  await requireAuthenticatedProfile();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title="Incidencias"
        description="Qué hacer si no puedes checar o si un registro no coincide."
      />

      <Card>
        <CardHeader>
          <CardTitle>Antes de pedir una corrección</CardTitle>
          <CardDescription>
            Conserva la evidencia y avisa a tu supervisor el mismo día.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm leading-6">
          <ol className="list-decimal space-y-2 pl-5 text-[var(--foreground)]">
            <li>
              Si la ubicación es imprecisa, sal a un lugar abierto y vuelve a
              intentar. No muevas la hora del teléfono.
            </li>
            <li>
              Si el permiso de ubicación está bloqueado, revisa la{" "}
              <Link
                href="/help/location"
                className="font-medium text-[var(--primary)] hover:underline"
              >
                guía de ubicación
              </Link>
              .
            </li>
            <li>
              Si perdiste el dispositivo o borraste los datos del navegador,
              pide a Recursos Humanos que revoque el dispositivo y genere un
              código nuevo.
            </li>
            <li>
              Si el registro quedó rechazado o no existe, informa a tu
              supervisor con la hora aproximada y el motivo.
            </li>
          </ol>

          <div className="flex items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--muted)]/50 p-3.5 text-xs text-[var(--muted-foreground)]">
            <Info className="h-4 w-4 shrink-0" />
            <span>
              El flujo formal de solicitud y autorización de correcciones se habilita junto con la revisión diaria. Mientras tanto, Recursos Humanos documenta el caso por el canal interno.
            </span>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <Link href="/clock" className={buttonStyles({ variant: "secondary" })}>
              Volver a mi checada
            </Link>
            <Link
              href="/help/location"
              className={buttonStyles({ variant: "ghost" })}
            >
              Guía de ubicación
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
