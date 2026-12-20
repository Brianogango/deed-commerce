/** At most two bounded attempts, only for reads. Never replay a payment or order. */
export async function sendWithRecovery(method: string, send: () => Promise<Response>) {
  if (method !== "GET") return send();
  let delay = 350;
  let cause: string;
  try {
    const response = await send();
    if (![408, 429, 500, 502, 503, 504].includes(response.status)) return response;
    const wait = response.headers.get("retry-after");
    if (wait !== null) {
      const ms = /^\d+$/.test(wait) ? Number(wait) * 1000 : Date.parse(wait) - Date.now();
      if (!Number.isFinite(ms) || ms > 1500) return response;
      delay = Math.max(delay, ms);
    } else if (response.status === 429) return response;
    cause = String(response.status);
    await response.body?.cancel().catch(() => undefined);
  } catch (error) {
    if ((error as Error)?.name === "AbortError") throw error;
    cause = (error as Error)?.name === "TimeoutError" ? "timeout" : "network";
  }
  console.warn(JSON.stringify({ event: "erp.read.retry", cause }));
  await new Promise(resolve => setTimeout(resolve, delay));
  return send();
}
