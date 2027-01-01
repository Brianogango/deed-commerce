export const missingKeyboard = (name: string) =>
  /\b(?:no|without|missing) (?:a |the )?keyboard\b|\bkeyboard (?:not included|missing)\b/i.test(name);

export function inspectionChecks(name: string, source: {label: string; result: "pass" | "fail" | "na" | null}[]) {
  const checks: {name: string; passed: boolean}[] = [];
  const notApplicable: string[] = [];
  for (const {label, result} of source) {
    if (result === "na" || (missingKeyboard(name) && /\bkeyboard\b/i.test(label))) {
      notApplicable.push(label);
    } else if (result === "pass" || result === "fail") {
      checks.push({name: label, passed: result === "pass"});
    }
  }
  return {checks, ...(notApplicable.length ? {notApplicable} : {})};
}
