import { indexNowKey } from "@/lib/indexnow";

/** The IndexNow key file, proving the store owns the URLs it submits. */
export function GET() {
  const key = indexNowKey();
  if (!key) return new Response("Not found", { status: 404 });
  return new Response(key, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
