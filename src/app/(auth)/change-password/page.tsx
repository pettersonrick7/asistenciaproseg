import Link from "next/link";
import { ShieldAlert } from "lucide-react";

import { ChangePasswordForm } from "@/app/(auth)/change-password/change-password-form";
import { logoutAction } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireAuthenticatedProfile } from "@/lib/auth/guards";
import { homePathForRole } from "@/lib/auth/permissions";

export default async function ChangePasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ recovery?: string }>;
}) {
  const { profile } = await requireAuthenticatedProfile({
    allowPasswordChange: true,
  });
  const params = await searchParams;
  const recovery = params.recovery === "1";
  const mandatory = profile.must_change_password;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">
          {recovery ? "Restablecer contraseña" : "Cambiar contraseña"}
        </CardTitle>
        <CardDescription>
          {mandatory
            ? "Antes de continuar debes reemplazar la contraseña temporal."
            : `Sesión de ${profile.full_name}.`}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {mandatory ? (
          <div className="flex items-center gap-2 rounded-lg border border-[var(--info-border)] bg-[var(--info-soft)]/50 p-3 text-xs text-[var(--info-strong)]">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>Por seguridad, la contraseña temporal no puede seguir en uso.</span>
          </div>
        ) : null}

        <ChangePasswordForm recovery={recovery} />

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-4 text-sm">
          <Link
            href={homePathForRole(profile.role)}
            className="font-medium text-[var(--primary)] hover:underline"
          >
            Volver
          </Link>

          <form action={logoutAction}>
            <Button type="submit" variant="ghost" size="sm">
              Cerrar sesión
            </Button>
          </form>
        </div>
      </CardContent>
    </Card>
  );
}
