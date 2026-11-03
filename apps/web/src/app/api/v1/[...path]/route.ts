import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ORIGIN = process.env.API_ORIGIN ?? "http://127.0.0.1:43110";

async function proxy(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const incoming = new URL(request.url);
  const target = `${ORIGIN}/api/v1/${path.map((segment) => encodeURIComponent(segment)).join("/")}${incoming.search}`;
  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.delete("connection");
  headers.delete("content-length");
  const method = request.method;
  const hasBody = method !== "GET" && method !== "HEAD";
  try {
    const upstream = await fetch(target, {
      method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      cache: "no-store",
    });
    const outgoing = new Headers(upstream.headers);
    for (const name of ["content-encoding", "content-length", "transfer-encoding", "connection"]) {
      outgoing.delete(name);
    }
    return new Response(upstream.body, { status: upstream.status, headers: outgoing });
  } catch (error) {
    const message = error instanceof Error ? error.message : "API is not reachable";
    return Response.json({ error: "bad_gateway", message }, { status: 502 });
  }
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
