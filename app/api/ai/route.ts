import { askClaude, assistantMode, MAX_MESSAGE, sampleAnswer, toReply } from "@/lib/ai/assistant";
import { allowMessage, sameOrigin } from "@/lib/ai/limits";
import { MAX_CONVERSATION, openConversation, sealConversation } from "@/lib/ai/transcript";
import { requestMeta } from "@/lib/auth/request";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/**
 * One turn with the shopping assistant (A1.7). The browser sends the new
 * message and the signed conversation; the answer comes back with product
 * cards built from the catalogue and the conversation re-signed.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  const body = (await req.json().catch(() => null)) as { message?: unknown; state?: unknown; lang?: unknown } | null;
  const lang = body?.lang === "sw" ? "sw" : "en";
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (!message || message.length > MAX_MESSAGE) return json({ error: "message" }, 400);

  const mode = assistantMode();
  if (mode === "off") return json({ error: "unavailable" }, 503);

  const { ip } = await requestMeta();
  const allowed = allowMessage(ip ?? "unknown");
  if (!allowed.ok) return json({ error: "rate_limited", retryAt: allowed.retryAt }, 429);

  const convo = (body?.state ? openConversation(body.state) : null) ?? { turns: [], count: 0 };
  if (convo.count >= MAX_CONVERSATION) return json({ error: "too_long" }, 400);

  const answer = mode === "claude" ? await askClaude(convo.turns, message, lang) : await sampleAnswer(convo.turns, message, lang);
  const reply = await toReply(answer, lang);
  const state = sealConversation({ turns: [...convo.turns, { u: message, a: JSON.stringify(answer).slice(0, 6000) }], count: convo.count + 1 });
  return json({ reply, state, sample: mode === "sample" });
}
