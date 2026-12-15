import type { Metadata } from "next";
import { CuentaClient } from "@/components/tienda/Cuenta";

export const metadata: Metadata = { title: "Mi cuenta" };

export default function CuentaPage() {
  return <CuentaClient />;
}
