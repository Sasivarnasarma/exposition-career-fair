import { NextResponse, type NextRequest } from "next/server";
import { adminReturnHeader, adminReturnPath } from "@/shared/admin-return";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete(adminReturnHeader);
  const destination = adminReturnPath(pathname + search);
  if (destination) requestHeaders.set(adminReturnHeader, destination);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = { matcher: "/admin/:path*" };
