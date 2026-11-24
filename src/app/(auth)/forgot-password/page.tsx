import { redirect } from "next/navigation";

import { ForgotPasswordForm } from "@/app/(auth)/forgot-password/forgot-password-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getSessionState } from "@/lib/auth/guards";
import { homePathForRole } from "@/lib/auth/permissions";

export default async function ForgotPasswordPage() {
  const state = await getSessionState();

  if (state?.profile?.active) {
    redirect(
      state.profile.must_change_password
        ? "/change-password"
        : homePathForRole(state.profile.role),
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Recuperar contraseña</CardTitle>
        <CardDescription>
          Ingresa tu correo. Si existe una cuenta, recibirás un enlace para
          establecer una nueva contraseña.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ForgotPasswordForm />
      </CardContent>
    </Card>
  );
}
