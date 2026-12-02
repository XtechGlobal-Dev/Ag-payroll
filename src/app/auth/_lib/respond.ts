import { authEnv } from "@server/config/env";

/** Redirect to a path on this app (built on APP_URL, never on the request's host) or to an absolute address. */
export function redirectTo(location: string, status: 302 | 303 = 302): Response {
  const target = location.startsWith("/") ? `${authEnv.appUrl}${location}` : location;
  return new Response(null, { status, headers: { location: target, "cache-control": "no-store" } });
}

/** A plain page for a sign-in that cannot go on, with a way to try again. */
export function problemPage(title: string, message: string, status = 400): Response {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
  const html = `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · Accountant Genie Payroll</title>
<style>body{font:15px system-ui,-apple-system,"Segoe UI",sans-serif;background:#f5f7fb;color:#0f172a;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px}
main{background:#fff;border:1px solid #e4e9f2;border-radius:12px;padding:28px 32px;max-width:460px;box-shadow:0 1px 2px rgba(15,19,48,.03),0 10px 30px -14px rgba(15,19,48,.12)}
img{display:block;width:140px;margin-bottom:6px}small{display:block;font-size:11px;font-weight:700;letter-spacing:.14em;color:#66708c;margin-bottom:18px}
h1{font-size:20px;margin:0 0 8px}p{color:#4b5675;margin:0 0 20px;line-height:1.5}
a{display:inline-block;background:#2563eb;color:#fff;font-weight:600;text-decoration:none;border-radius:8px;padding:10px 18px}</style></head>
<body><main><img src="/images/logo-full.png" alt="Accountant Genie"><small>PAYROLL</small><h1>${esc(title)}</h1><p>${esc(message)}</p><a href="/auth/login">Try again</a></main></body></html>`;
  return new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
