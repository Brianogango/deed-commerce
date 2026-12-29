/**
 * Where Pesapal sends the customer after paying (its callback_url). The card
 * form sits in a frame on the shop's own card page, so Pesapal's return lands
 * inside that frame: this tiny page lifts the customer out of it onto the
 * order's status page, which then waits for the ERP to confirm the payment.
 * Opened outside a frame (the customer went to Pesapal's page directly), it
 * simply goes to the status page. It shows nothing and decides nothing: the
 * payment counts only once the ERP has checked it with Pesapal.
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/card-return/[number]">) {
  const { number } = await ctx.params;
  const safe = /^[A-Z0-9-]{3,40}$/i.test(number) ? number : "";
  const target = safe ? `/checkout/status/${safe}` : "/account/orders";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Payment received</title></head><body style="font-family:system-ui,sans-serif;color:#20164d;padding:24px">
<p>Checking your payment… <a href="${target}" target="_top">Continue</a></p>
<script>(function(){var u=${JSON.stringify(target)};try{if(window.top!==window.self){window.top.location.replace(u);return}}catch(e){}window.location.replace(u)})();</script>
</body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
