import Link from "next/link";
import { redirect } from "next/navigation";

import { LoginForm } from "@/app/(auth)/login/login-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getSessionState } from "@/lib/auth/guards";
import { homePathForRole } from "@/lib/auth/permissions";

const errorMessages: Record<string, string> = {
  inactive:
    "Tu cuenta está desactivada. Contacta a Recursos Humanos para reactivarla.",
  profile:
    "Tu cuenta no tiene un perfil configurado. Contacta a Recursos Humanos.",
  recovery:
    "El enlace de recuperación no es válido o ya venció. Solicita uno nuevo.",
  session: "Tu sesión venció. Inicia sesión de nuevo.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const state = await getSessionState();

  if (state?.profile?.active) {
    if (state.profile.must_change_password) {
      redirect("/change-password");
    }

    redirect(homePathForRole(state.profile.role));
  }

  const params = await searchParams;
  const errorMessage = params.error ? errorMessages[params.error] : undefined;

  return (
    <Card>
      <CardHeader>
        <p className="text-sm font-semibold text-[var(--primary)]">
          Asistencia
        </p>
        <CardTitle className="text-xl">Inicia sesión</CardTitle>
        <CardDescription>
          Usa la cuenta que te proporcionó Recursos Humanos.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {errorMessage ? (
          <div className="rounded-lg border border-[var(--destructive)]/30 bg-[var(--destructive)]/10 p-3 text-xs text-[var(--destructive)]">
            {errorMessage}
          </div>
        ) : null}
        <LoginForm />

        <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-4 text-sm">
          <Link
            href="/forgot-password"
            className="font-medium text-[var(--primary)] hover:underline"
          >
            Olvidé mi contraseña
          </Link>
          <p className="text-xs leading-5 text-[var(--muted-foreground)]">
            El acceso es por invitación. No existe registro público.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
