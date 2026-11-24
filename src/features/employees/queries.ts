import "server-only";

import type { User } from "@supabase/supabase-js";

import { createAdminClient } from "@/lib/supabase/admin";

export type AuthUserSummary = {
  id: string;
  email: string | null;
  bannedUntil: string | null;
};

async function listAllAuthUsers(): Promise<User[]> {
  const admin = createAdminClient();
  const users: User[] = [];
  const perPage = 1000;
  let page = 1;

  while (page <= 20) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });

    if (error) {
      throw error;
    }

    users.push(...data.users);

    if (data.users.length < perPage) {
      break;
    }

    page += 1;
  }

  return users;
}

export async function getAuthUserSummaries(): Promise<{
  users: Map<string, AuthUserSummary>;
  error: string | null;
}> {
  try {
    const authUsers = await listAllAuthUsers();
    const users = new Map<string, AuthUserSummary>();

    authUsers.forEach((user) => {
      users.set(user.id, {
        id: user.id,
        email: user.email ?? null,
        bannedUntil: user.banned_until ?? null,
      });
    });

    return { users, error: null };
  } catch (error) {
    console.error("No se pudo consultar el directorio de Auth", {
      message: error instanceof Error ? error.message : "unknown",
    });

    return {
      users: new Map(),
      error:
        "No se pudieron cargar los correos desde Auth. Revisa la Secret Key del servidor.",
    };
  }
}

export async function findAuthUserByEmail(
  email: string,
): Promise<User | null> {
  const normalizedEmail = email.trim().toLowerCase();
  const authUsers = await listAllAuthUsers();

  return (
    authUsers.find(
      (user) => (user.email ?? "").trim().toLowerCase() === normalizedEmail,
    ) ?? null
  );
}
