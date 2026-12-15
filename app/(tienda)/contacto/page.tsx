import type { Metadata } from "next";
import { MessageCircle, Camera, Users } from "lucide-react";
import { waLink } from "@/lib/whatsapp";
import { FACEBOOK_URL, INSTAGRAM_URL } from "@/lib/marca";

export const metadata: Metadata = { title: "Contacto" };

export default function ContactoPage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <h1 className="font-heading text-2xl font-bold text-navy">Contacto</h1>
      <p className="mt-1 text-muted">
        ¿Buscas algo que no está en el catálogo o quieres cotizar? Escríbenos. Respondemos en horario hábil y los pedidos
        de la página los recibimos a cualquier hora.
      </p>
      <div className="mt-6 space-y-3">
        <a href={waLink("Hola, quiero hacer una consulta:")} target="_blank" rel="noopener noreferrer" className="tarjeta flex items-center gap-4 p-4 hover:border-deep">
          <span className="flex h-11 w-11 items-center justify-center rounded-md bg-whatsapp text-white"><MessageCircle size={22} aria-hidden /></span>
          <span>
            <span className="block font-semibold">WhatsApp</span>
            <span className="num block text-sm text-muted">310 799 2293</span>
          </span>
        </a>
        <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="tarjeta flex items-center gap-4 p-4 hover:border-deep">
          <span className="flex h-11 w-11 items-center justify-center rounded-md bg-bg-soft text-navy"><Camera size={22} aria-hidden /></span>
          <span>
            <span className="block font-semibold">Instagram</span>
            <span className="block text-sm text-muted">@ddentibox</span>
          </span>
        </a>
        <a href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer" className="tarjeta flex items-center gap-4 p-4 hover:border-deep">
          <span className="flex h-11 w-11 items-center justify-center rounded-md bg-bg-soft text-navy"><Users size={22} aria-hidden /></span>
          <span>
            <span className="block font-semibold">Facebook</span>
            <span className="block text-sm text-muted">DentiBox Depósito</span>
          </span>
        </a>
      </div>
    </div>
  );
}
