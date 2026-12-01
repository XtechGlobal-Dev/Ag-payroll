import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, PUBLIC_PATHS } from "@server/auth/constants";

/**
 * Optimistic check only: no session cookie on a private page → /login.
 * The real check (session in the database, role, temporary password) runs in server/auth/dal.ts on every page and action.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!isPublic && !request.cookies.has(COOKIE.session)) {
    return NextResponse.redirect(new URL("/login", request.nextUrl));
  }
  return NextResponse.next();
}

export const config = {
  // API routes answer 401 themselves; static files never need a session.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|ico|webp)$).*)"],
};
