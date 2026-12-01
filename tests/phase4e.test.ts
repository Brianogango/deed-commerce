import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));

import { getProducts } from "@/lib/erp/client";
import { findModel, fitsFor, listModels, lookupPart } from "@/lib/erp/parts";

describe("parts finder (A1.13)", () => {
  beforeAll(() => {
    delete process.env.ERP_BASE_URL;
  });

  const fitOf = async (model: string, productId: string) => (await fitsFor(model))!.parts.find((p) => p.productId === productId)!.fit;

  it("the design's example, a ThinkPad T14 Gen 1: slots, maximum and speed are stated per part", async () => {
    expect(await fitOf("thinkpad-t14-gen1", "p-kingston-16gb")).toEqual({ status: "compatible", reason: "free_slots", value: 1 });
    expect(await fitOf("thinkpad-t14-gen1", "p-kingston-32gb")).toEqual({ status: "compatible", reason: "max_total", value: 48 });
    expect(await fitOf("thinkpad-t14-gen1", "p-crucial-16gb-2666")).toEqual({ status: "works", reason: "runs_at", value: 2666 });
    expect(await fitOf("thinkpad-t14-gen1", "p-crucial-16gb-ddr5")).toEqual({ status: "incompatible", reason: "needs", value: "DDR4" });
    expect(await fitOf("thinkpad-t14-gen1", "p-lenovo-65w-usbc")).toEqual({ status: "compatible" });
    expect(await fitOf("thinkpad-t14-gen1", "p-lenovo-5b10w13930")).toEqual({ status: "compatible", reason: "fitted_free" });
  });

  it("parts that don't fit are listed with why, not hidden", async () => {
    const t14 = (await fitsFor("thinkpad-t14-gen1"))!.parts;
    expect(t14.some((p) => p.fit.status === "incompatible")).toBe(true);
    expect(await fitOf("thinkpad-t14-gen1", "p-samsung-870-1tb")).toEqual({ status: "incompatible", reason: "needs", value: "M.2 NVMe" });
    expect(await fitOf("thinkpad-t14-gen1", "p-lenovo-01av489")).toEqual({ status: "incompatible" });
    expect(await fitOf("probook-450-g3", "p-kingston-16gb")).toEqual({ status: "incompatible", reason: "needs", value: "DDR3L" });
    expect(await fitOf("probook-450-g3", "p-lenovo-65w-usbc")).toEqual({ status: "incompatible", reason: "needs", value: "HP barrel plug" });
    expect(await fitOf("probook-450-g3", "p-samsung-870-1tb")).toEqual({ status: "compatible" });
  });

  it("faster memory runs at the machine's speed; with no memory soldered on, the limit is the maximum", async () => {
    expect(await fitOf("thinkpad-t480", "p-kingston-16gb")).toEqual({ status: "compatible", reason: "runs_at", value: 2400 });
    expect(await fitOf("elitebook-840-g8", "p-kingston-16gb")).toEqual({ status: "compatible", reason: "max_total", value: 64 });
  });

  it("every part in the rules is a product on the store", async () => {
    const ids = new Set((await getProducts()).map((p) => p.id));
    for (const m of await listModels()) for (const p of (await fitsFor(m.slug))!.parts) expect(ids.has(p.productId), p.productId).toBe(true);
  });

  it("a model is found from its slug or from what people type", async () => {
    const models = await listModels();
    for (const q of ["thinkpad-t14-gen1", "Lenovo ThinkPad T14 Gen 1", "thinkpad t14 gen 1", "ThinkPad T14 Gen 1"]) expect(findModel(models, q)?.slug, q).toBe("thinkpad-t14-gen1");
    expect(findModel(models, "Toshiba Satellite")).toBeUndefined();
    expect(findModel(models, "")).toBeUndefined();
  });

  it("a part number or FRU finds the part and the machines it fits", async () => {
    const r = await lookupPart(" 5b10w13930 ");
    expect(r?.productId).toBe("p-lenovo-5b10w13930");
    expect(r?.fits.map((m) => m.slug)).toEqual(["thinkpad-t14-gen1"]);
    expect((await lookupPart("KVR32S22D8/16"))!.fits.length).toBeGreaterThan(2);
    expect(await lookupPart("NOPE-123")).toBeNull();
    expect(await lookupPart("ab")).toBeNull();
  });
});
