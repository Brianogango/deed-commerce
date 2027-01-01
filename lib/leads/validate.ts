import type { LeadRequest } from "../erp/types";
import { normaliseKenyanPhone } from "../phone";

export type LeadFieldErrors = Partial<Record<"serviceType" | "contactName" | "phone" | "email" | "details" | "sites" | "devices" | "preferredDate" | "company", string>>;

const SERVICE_TYPES = {
  it_service: ["IT support contract", "CCTV installation", "Network and Wi-Fi setup", "Device setup and deployment", "Repairs for an office", "IT equipment disposal", "Something else"],
  business: ["Laptops for a team", "Desktops and monitors", "Printers and consumables", "Software licences", "A business account", "Something else"],
} as const;

/** Public quote forms: IT services and business. Agent referrals have their own form (A5.6). */
type FormKind = keyof typeof SERVICE_TYPES;

export function serviceTypes(kind: FormKind): readonly string[] {
  return SERVICE_TYPES[kind];
}

function text(form: FormData, key: string, max = 200): string {
  const v = form.get(key);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function optionalCount(raw: string): number | undefined | null {
  if (!raw) return undefined;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= 100_000 ? n : null;
}

/** Errors are written in plain words, shown under the field (§14.4). */
export function validateLead(form: FormData, kind: FormKind, source: string): { lead?: LeadRequest; errors: LeadFieldErrors } {
  const errors: LeadFieldErrors = {};
  const serviceType = text(form, "serviceType");
  const contactName = text(form, "contactName", 120);
  const phoneRaw = text(form, "phone", 30);
  const email = text(form, "email", 200);
  const company = text(form, "company", 160);
  const details = text(form, "details", 4000);
  const sites = optionalCount(text(form, "sites", 10));
  const devices = optionalCount(text(form, "devices", 10));
  const preferredDate = text(form, "preferredDate", 10);

  if (!serviceTypes(kind).includes(serviceType)) errors.serviceType = "Choose what you need help with.";
  if (contactName.length < 2) errors.contactName = "Tell us who to ask for.";
  const phone = normaliseKenyanPhone(phoneRaw);
  if (!phone) errors.phone = "Enter a Kenyan mobile number, like 0712 345 678 or +254 712 345 678.";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "That email address doesn't look right.";
  if (kind === "business" && company.length < 2) errors.company = "Enter your organisation's name.";
  if (details.length < 10) errors.details = "Tell us a little more so we can quote accurately.";
  if (sites === null) errors.sites = "Enter a whole number.";
  if (devices === null) errors.devices = "Enter a whole number.";
  if (preferredDate) {
    const d = new Date(`${preferredDate}T00:00:00+03:00`);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (Number.isNaN(d.getTime())) errors.preferredDate = "Choose a date.";
    else if (d.getTime() < today.getTime() - 86_400_000) errors.preferredDate = "Choose today or a later date.";
  }

  if (Object.keys(errors).length) return { errors };
  return {
    errors,
    lead: {
      kind,
      serviceType,
      company: company || undefined,
      contactName,
      phone: phone!,
      email: email || undefined,
      sites: sites ?? undefined,
      devices: devices ?? undefined,
      details,
      preferredDate: preferredDate || undefined,
      source,
    },
  };
}
