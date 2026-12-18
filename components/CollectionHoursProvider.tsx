"use client";

import { createContext, type ReactNode } from "react";
import type { OpeningHours } from "@/lib/erp/types";

export interface Shop {
  id: string;
  hours: OpeningHours[];
}
interface Hours {
  shops: Shop[];
  holidays: string[];
  cutoffMins: number;
}

export const Ctx = createContext<Hours>({ shops: [], holidays: [], cutoffMins: 60 });

export function CollectionHoursProvider({ value, children }: { value: Hours; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
