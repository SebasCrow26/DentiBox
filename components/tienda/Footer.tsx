import { demoLocal } from "@/lib/demo";
import Link from "next/link";
import { FACEBOOK_URL, INSTAGRAM_URL } from "@/lib/marca";
import { waLink } from "@/lib/whatsapp";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-border bg-surface pb-24 md:pb-0">
      <div className="mx-auto grid max-w-page gap-8 px-4 py-10 sm:px-6 md:grid-cols-3">
        <div>
          <p className="font-heading text-lg font-bold text-navy">DentiBox</p>
          <p className="mt-1 max-w-xs text-sm text-muted">
            Depósito de insumos odontológicos en Bogotá. Haz tu pedido aquí y coordinamos la entrega en tu consultorio.
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold">Tienda</p>
          <ul className="mt-2 space-y-1.5 text-sm text-muted">
            <li><Link href="/" className="hover:text-deep">Catálogo</Link></li>
            <li><Link href="/pedido" className="hover:text-deep">Mi pedido</Link></li>
            <li><Link href="/cuenta" className="hover:text-deep">Mi cuenta</Link></li>
            <li><Link href="/admin" className="hover:text-deep">Panel admin</Link></li>
            <li><Link href="/contacto" className="hover:text-deep">Contacto</Link></li>
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold">Escríbenos</p>
          <ul className="mt-2 space-y-1.5 text-sm text-muted">
            <li><a href={waLink()} target="_blank" rel="noopener noreferrer" className="hover:text-deep">WhatsApp 310 799 2293</a></li>
            <li><a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="hover:text-deep">Instagram</a></li>
            <li><a href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer" className="hover:text-deep">Facebook</a></li>
          </ul>
        </div>
      </div>
      <p className="border-t border-border py-4 text-center text-xs text-muted-light">© {new Date().getFullYear()} DentiBox{demoLocal && <> · Fotos de referencia de <a className="underline" href="https://dentalsupplycolombia.com/">Dental Supply Colombia</a> y <a className="underline" href="https://dental83.com/">Dental 83</a>. Los pedidos de prueba se reinician al cerrar el servidor.</>}</p>
    </footer>
  );
}
