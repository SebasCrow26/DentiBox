"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function AuthPanel() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [modo, setModo] = useState<"entrar" | "crear">("entrar");
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createClient();
    if (!supabase) return setMsg("La tienda no está conectada todavía.");
    if (!email || !password) return setMsg("Escribe tu correo y tu contraseña.");
    if (modo === "crear" && password.length < 6) return setMsg("La contraseña debe tener al menos 6 caracteres.");
    setOcupado(true);
    setMsg("");
    const { error } =
      modo === "entrar"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth/callback` } });
    setOcupado(false);
    if (error) {
      setMsg(/Invalid login/i.test(error.message) ? "Correo o contraseña incorrectos." : error.message);
    } else if (modo === "crear") {
      setMsg("Cuenta creada. Si te llega un correo de confirmación, ábrelo para activarla.");
    }
  }

  async function conGoogle() {
    const supabase = createClient();
    if (!supabase) return;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) setMsg(error.message);
  }

  return (
    <div className="tarjeta p-5 sm:p-6">
      <button type="button" onClick={conGoogle} className="btn-borde h-12 w-full">
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        Continuar con Google
      </button>

      <div className="my-5 flex items-center gap-3 text-xs text-muted-light">
        <span className="h-px flex-1 bg-border" /> o con tu correo <span className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={enviar} className="space-y-3">
        <div>
          <label htmlFor="email" className="etiqueta">Correo</label>
          <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tucorreo@consultorio.com" className="campo" />
        </div>
        <div>
          <label htmlFor="password" className="etiqueta">Contraseña</label>
          <input
            id="password"
            type="password"
            autoComplete={modo === "entrar" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="campo"
          />
        </div>
        {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
        <button type="submit" disabled={ocupado} className="btn-oscuro h-12 w-full">
          {ocupado ? "Un momento…" : modo === "entrar" ? "Ingresar" : "Crear cuenta"}
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-muted">
        {modo === "entrar" ? "¿Primera vez?" : "¿Ya tienes cuenta?"}{" "}
        <button type="button" onClick={() => { setModo(modo === "entrar" ? "crear" : "entrar"); setMsg(""); }} className="font-semibold text-deep hover:underline">
          {modo === "entrar" ? "Crea tu cuenta" : "Ingresa"}
        </button>
      </p>
    </div>
  );
}
