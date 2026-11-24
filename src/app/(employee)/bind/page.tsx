import { requireAuthenticatedProfile } from "@/lib/auth/guards";
import { BindClient } from "@/app/(employee)/bind/bind-client";

export default async function BindPage() {
  const { profile } = await requireAuthenticatedProfile();

  if (profile.role !== "employee") {
    return (
      <div className="mx-auto max-w-2xl p-6 text-center">
        <p className="text-[var(--muted-foreground)]">
          Solo los empleados pueden vincular dispositivos.
        </p>
      </div>
    );
  }

  return <BindClient />;
}
