import type { ReactNode } from "react";

import { RequireRole } from "@/components/dashboard/require-role";

// Registration is for head-office staff; every step below is checked here.
export default function RegisterLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <RequireRole audience={["hq"]}>{children}</RequireRole>;
}
