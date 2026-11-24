const MISSING_ENV_MESSAGE =
  "Falta configuración de Supabase. Revisa las variables de entorno del proyecto.";

function required(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`${MISSING_ENV_MESSAGE} Variable requerida: ${name}`);
  }

  return value;
}

export function getSupabasePublicConfig(): { url: string; key: string } {
  return {
    url: required("NEXT_PUBLIC_SUPABASE_URL"),
    key: required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
  };
}

export function getSupabaseAdminConfig(): { url: string; key: string } {
  return {
    url: required("SUPABASE_URL"),
    key: required("SUPABASE_SECRET_KEY"),
  };
}

export function getConfiguredSiteUrl(): string | null {
  return process.env.NEXT_PUBLIC_SITE_URL || null;
}
