export const WHATSAPP_NUMBER = "573107992293";

export function waLink(texto?: string, numero: string = WHATSAPP_NUMBER): string {
  const n = numero.replace(/\D/g, "");
  const destino = n.length === 10 ? "57" + n : n;
  return `https://wa.me/${destino}${texto ? `?text=${encodeURIComponent(texto)}` : ""}`;
}
