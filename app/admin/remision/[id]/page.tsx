import { Remision } from "@/components/admin/Remision";

export const runtime = "edge";

type Params = Promise<{ id: string }>;

export default async function RemisionPage({ params }: { params: Params }) {
  const { id } = await params;
  return <Remision id={id} />;
}
