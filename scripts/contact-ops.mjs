// Run locally with CONTACT_OPS_SECRET and STORE_ORIGIN set in the operator's environment.
// node scripts/contact-ops.mjs [retry CUSTOMER_ID]
const key = process.env.CONTACT_OPS_SECRET;
const url = new URL("/api/ops/contacts", process.env.STORE_ORIGIN);
if (!key || key.length < 32 || (url.protocol !== "https:" && url.hostname !== "localhost")) throw Error("Check HTTPS origin and operations key");
const [action, id] = process.argv.slice(2);
async function call(body) {
  const response = await fetch(url, {
    method: body ? "POST" : "GET", redirect: "error",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw Error("Contact operations returned " + response.status);
  return response.json();
}
if (action === "retry" && id) console.log(await call({ id }));
const { counts, lastSync, queue, history } = await call();
console.log("Last confirmed contact sync", lastSync?.at ?? "none recorded");
console.table(counts);
console.table(queue.map(({ erpEvents, ...item }) => ({ ...item, latest: erpEvents[0]?.outcome })));
console.table(history);
