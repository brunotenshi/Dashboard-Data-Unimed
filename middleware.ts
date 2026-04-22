/**
 * Vercel Edge Middleware — fails closed on every protected request.
 *
 * Uses `@vercel/edge` (not `next/server`) because this is a pure Vercel
 * project, not a Next.js app.
 *
 * OWASP A01 (Broken Access Control): any error or missing cookie redirects
 * to /login.
 */
import { next, rewrite } from '@vercel/edge';
import { verifySessionToken } from './lib/jwt';

export const config = {
  matcher: [
    /*
     * Match everything EXCEPT:
     *  - /login, /login.html
     *  - /api/auth/* (request-link, verify, logout)
     *  - /logo-unimed.svg
     *  - favicon
     */
    '/((?!login|api/auth|logo-unimed\\.svg|favicon\\.ico).*)',
  ],
};

const SESSION_COOKIE = 'umd_session';

export default async function middleware(req: Request): Promise<Response> {
  const cookieHeader = req.headers.get('cookie') ?? '';
  const token = readCookie(cookieHeader, SESSION_COOKIE);

  if (!token) return redirectToLogin(req);

  try {
    await verifySessionToken(token);
    return next();
  } catch {
    const res = redirectToLogin(req);
    // Clear the invalid cookie so the browser stops sending it.
    res.headers.append(
      'Set-Cookie',
      `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`,
    );
    return res;
  }
}

function readCookie(header: string, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return rest.join('=');
  }
  return null;
}

function redirectToLogin(req: Request): Response {
  const url = new URL(req.url);
  url.pathname = '/login';
  url.search = '';
  return Response.redirect(url.toString(), 302);
}
