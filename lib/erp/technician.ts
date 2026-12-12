/**
 * The technician's name as the ERP sends it, or "Deed workshop" when it is missing or is a
 * placeholder account ("Test", "Admin"…): a made-up name on the bench record undermines it.
 */
export function technicianName(raw: string | null | undefined): string {
  const name = raw?.trim() ?? "";
  if (!name || /^(test(er|ing)?|admin(istrator)?|user|system|demo|default|sample|guest|n\/?a|none|unknown|-+|\.+)[\s_-]*\d*$/i.test(name)) return "Deed workshop";
  return name;
}
