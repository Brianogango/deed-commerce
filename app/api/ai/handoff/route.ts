import { parseAnswer } from "@/lib/ai/assistant";
import { sameOrigin } from "@/lib/ai/limits";
import { openConversation } from "@/lib/ai/transcript";
import { getSession, hasPhone } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { raiseTicket } from "@/lib/support";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/**
 * "Talk to a person" from the assistant (A1.7): raises a support request
 * (A3.10) with the conversation, so the customer doesn't repeat themselves.
 * Signed-out visitors are asked to sign in first; the chat waits for them.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  const session = await getSession();
  if (!session) return json({ signIn: true });
  if (!hasPhone(session.customer)) return json({ error: "Add a phone number to your account (Sign-in and security) so Support can reach you." }, 400);
  const body = (await req.json().catch(() => null)) as { state?: unknown; note?: unknown } | null;
  const convo = openConversation(body?.state);
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 500) : "";
  const lines = (convo?.turns ?? []).flatMap((t) => [`Customer: ${t.u}`, `Assistant: ${parseAnswer(t.a)?.message ?? ""}`]);
  const text = [note && `Customer's note: ${note}`, "Conversation with the shopping assistant:", ...lines].filter(Boolean).join("\n\n");
  const r = await raiseTicket(session.customer, { topic: "product", subject: "Help choosing a product", body: lines.length || note ? text.slice(-2000) : "The customer asked to talk to a person from the shopping assistant." });
  if (!r.ok) return json({ error: r.errors.form ?? Object.values(r.errors)[0] ?? "error" }, 400);
  const ticket = await db.supportTicket.findFirst({ where: { erpTicketId: r.ticketId }, select: { number: true } });
  return json({ ok: true, number: ticket?.number ?? "", href: `/account/support?t=${encodeURIComponent(r.ticketId)}` });
}
