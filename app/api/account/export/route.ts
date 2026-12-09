import { exportCustomerData } from "@/lib/account-data";
import { getSession } from "@/lib/auth/session";

/** "Download my data" (A3.11): the signed-in customer's own store records, as a JSON file. */
export async function GET() {
  const session = await getSession();
  // Past the recycled-number check only (§9): a reassigned number must not download the old owner's data.
  if (!session || !session.fullAccess) return Response.json({ error: "Sign in to download your data." }, { status: 401 });
  const data = await exportCustomerData(session.customerId);
  const day = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="deed-my-data-${day}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
