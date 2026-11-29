import { RequestBuilder } from "@/components/business/RequestBuilder";
import { requireBiz } from "@/lib/business/session";
import { db } from "@/lib/db";
import { getBudgets, getCatalogue } from "@/lib/erp/business";

export default async function NewRequestPage() {
  const s = await requireBiz("/b/requests/new");
  const id = s.user.organisation.erpCompanyId;
  const [catalogue, budgets, addresses] = await Promise.all([id ? getCatalogue(id) : [], id ? getBudgets(id) : [], db.businessAddress.findMany({ where: { organisationId: s.user.organisationId } })]);
  return (
    <>
      <h1 className="t-h1" style={{ marginBottom: 16 }}>
        New purchase request
      </h1>
      <RequestBuilder
        catalogue={catalogue.map((c) => ({ productId: c.productId, name: c.name, category: c.category, contractPrice: c.contractPrice }))}
        costCentres={budgets.map((b) => ({ code: b.costCentre, label: `${b.costCentre} · ${b.department}` }))}
        addresses={addresses.map((a) => `${a.label} · ${a.address}`)}
      />
    </>
  );
}
