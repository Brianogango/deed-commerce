import { describe, expect, it } from "vitest";

import { brandOf, tidyName } from "@/lib/erp/from-erp";

describe("card names from the ERP", () => {
  it("shows one inch mark where the ERP has a spreadsheet-escaped pair", () => {
    expect(tidyName('Dell SE2225HM 21.5"" FHD Monitor, Black Color', "Dell")).toBe('Dell SE2225HM 21.5" FHD Monitor, Black Color');
    expect(tidyName('Dell SE2725HM 27"" FHD Monitor', "Dell")).toBe('Dell SE2725HM 27" FHD Monitor');
  });

  it("drops quotes an import wrapped round the whole name, and leaves real inch marks", () => {
    expect(tidyName('"HP 24mh Monitor"', "HP")).toBe("HP 24mh Monitor");
    expect(tidyName('HP 15.6" Laptop Bag', "HP")).toBe('HP 15.6" Laptop Bag');
    expect(tidyName('24" and 27" Monitor Arm', "Generic")).toBe('24" and 27" Monitor Arm');
  });

  it("knows ARZOPA as a maker, so its monitors get a brand line", () => {
    expect(brandOf({ name: "ARZOPA Z3FC Portable Ultra Slim Gaming Monitor", specs: {} })).toBe("ARZOPA");
  });
});
