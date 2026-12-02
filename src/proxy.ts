import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, PUBLIC_PATHS } from "@server/auth/constants";

/**
 * Optimistic check only: no Payroll session cookie on a private page → sign in with Accountant Genie,
 * coming back to the same page. The real check (session in the database, renewed with Accountant Genie,
 * access to the business) runs in server/auth on every page, action and API call.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!isPublic && !request.cookies.has(COOKIE.session)) {
    const login = new URL("/auth/login", request.nextUrl);
    login.searchParams.set("returnTo", pathname + search);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  // API routes answer 401 themselves; static files never need a session.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|ico|webp)$).*)"],
};
