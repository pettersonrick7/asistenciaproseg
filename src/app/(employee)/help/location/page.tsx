import Link from "next/link";

import { buttonStyles } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireAuthenticatedProfile } from "@/lib/auth/guards";

export default async function LocationHelpPage() {
  await requireAuthenticatedProfile();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Permisos de ubicación
        </h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          La ubicación se solicita únicamente cuando intentas checar.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>iPhone / Safari</CardTitle>
          <CardDescription>
            También aplica si instalaste la app en la pantalla de inicio.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm leading-6">
          <p>
            Abre Ajustes → Privacidad y seguridad → Localización → Safari (o la
            app instalada) y elige “Al usar la app”.
          </p>
          <p>
            Activa “Ubicación precisa”. Si la opción está desactivada, el radio
            de la geocerca puede fallar.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Android / Chrome</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm leading-6">
          <p>
            Mantén presionado el icono de Chrome o de la app instalada, abre
            Información de la app → Permisos → Ubicación y elige “Permitir”.
          </p>
          <p>
            Revisa también que la ubicación del sistema esté activada y en modo
            de alta precisión.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Buenas prácticas</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm leading-6">
          <p>
            Espera unos segundos a que el teléfono obtenga una lectura precisa.
            En interiores la señal puede ser mala.
          </p>
          <p>
            No uses VPN, ubicaciones simuladas ni cambies la hora del
            dispositivo: la hora oficial siempre viene del servidor.
          </p>
          <p>
            Si el permiso está bloqueado, la app no puede pedirlo de nuevo hasta
            que lo habilites en la configuración del navegador o del sistema.
          </p>
          <div className="pt-2">
            <Link
              href="/clock"
              className={buttonStyles({ variant: "secondary" })}
            >
              Volver a mi checada
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
