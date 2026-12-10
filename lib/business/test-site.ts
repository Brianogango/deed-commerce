import "server-only";

import { isMockMode } from "../erp/client";

/** Test-site controls that play Deed's side are shown only against the stand-in ERP, never on the live site. */
export const showMockControls = () => isMockMode() && process.env.SITE_ENV !== "production";
