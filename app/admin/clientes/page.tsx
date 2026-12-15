import { ClientesAdmin } from "@/components/admin/ClientesAdmin";

export default function ClientesPage() {
  return (
    <div>
      <h1 className="mb-4 font-heading text-2xl font-bold text-navy">Clientes</h1>
      <ClientesAdmin />
    </div>
  );
}
