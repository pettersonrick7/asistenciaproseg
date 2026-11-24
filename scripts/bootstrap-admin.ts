import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

const environmentSchema = z.object({
  SUPABASE_URL: z.string().url(),
  SUPABASE_SECRET_KEY: z.string().min(1),
  ADMIN_EMAIL: z.string().email(),
  ADMIN_PASSWORD: z.string().min(12),
  ADMIN_FULL_NAME: z.string().trim().min(1),
});

const parsedEnvironment = environmentSchema.safeParse(process.env);

if (!parsedEnvironment.success) {
  console.error(
    parsedEnvironment.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("\n"),
  );
  process.exit(1);
}

const environment = parsedEnvironment.data;
const supabase = createClient(
  environment.SUPABASE_URL,
  environment.SUPABASE_SECRET_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  },
);

let createdUserId: string | null = null;

try {
  const { data, error } = await supabase.auth.admin.createUser({
    email: environment.ADMIN_EMAIL,
    password: environment.ADMIN_PASSWORD,
    email_confirm: true,
  });

  if (error) {
    throw error;
  }

  createdUserId = data.user.id;

  const { error: profileError } = await supabase.from("profiles").insert({
    id: createdUserId,
    full_name: environment.ADMIN_FULL_NAME,
    role: "admin",
    active: true,
    must_change_password: true,
  });

  if (profileError) {
    throw profileError;
  }

  console.log(`Primer administrador creado: ${createdUserId}`);
} catch (error) {
  if (createdUserId) {
    const { error: cleanupError } = await supabase.auth.admin.deleteUser(
      createdUserId,
    );

    if (cleanupError) {
      console.error(
        `Falló la compensación de Auth para ${createdUserId}: ${cleanupError.message}`,
      );
    }
  }

  console.error(error instanceof Error ? error.message : "Falló el bootstrap");
  process.exitCode = 1;
}
