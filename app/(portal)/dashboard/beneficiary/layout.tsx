import type { ReactNode } from "react";

import { RequireRole } from "@/components/dashboard/require-role";

// Household records are for head-office staff; every page below is checked here.
export default function BeneficiaryLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <RequireRole audience={["hq"]}>{children}</RequireRole>;
}
