import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getSupabasePublicConfig } from "@/lib/env";
import type { Database } from "@/types/database";

type PendingCookie = {
  name: string;
  value: string;
  options: CookieOptions;
};

const PUBLIC_PATH_PREFIXES = ["/login", "/forgot-password", "/auth"];

function isPublicPath(pathname: string): boolean {
  return (
    PUBLIC_PATH_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    ) ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js" ||
    pathname === "/favicon.ico" ||
    pathname.startsWith("/icons/")
  );
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  let pendingCookies: PendingCookie[] = [];
  const { pathname } = request.nextUrl;
  const { url, key } = getSupabasePublicConfig();

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });

        response = NextResponse.next({ request });

        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });

        pendingCookies = cookiesToSet;
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (pathname.startsWith("/api")) {
    if (!user) {
      return NextResponse.json(
        { error: "No autenticado." },
        { status: 401, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  if (user && (pathname === "/login" || pathname === "/forgot-password")) {
    return redirectWithCookies(request, pendingCookies, "/");
  }

  if (!user && !isPublicPath(pathname)) {
    const loginUrl = new URL("/login", request.url);

    if (pathname !== "/") {
      loginUrl.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
    }

    return redirectWithCookies(
      request,
      pendingCookies,
      `${loginUrl.pathname}${loginUrl.search}`,
    );
  }

  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

function redirectWithCookies(
  request: NextRequest,
  pendingCookies: PendingCookie[],
  path: string,
) {
  const redirectResponse = NextResponse.redirect(new URL(path, request.url));

  pendingCookies.forEach(({ name, value, options }) => {
    redirectResponse.cookies.set(name, value, options);
  });

  redirectResponse.headers.set("Cache-Control", "private, no-store");
  return redirectResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|icons/).*)",
  ],
};
