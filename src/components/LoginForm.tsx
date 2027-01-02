"use client";

import { useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { CampoPalavraChave } from "@/components/CampoPalavraChave";
import { Recado } from "@/components/PaginaSimples";
import { mensagemDeEntrada } from "@/lib/mensagem-de-entrada";

export function LoginForm({
  callbackUrl,
  erroInicial,
}: {
  callbackUrl: string;
  /** Erro que veio no endereço, de uma entrada que saiu desta página. */
  erroInicial?: string;
}) {
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(
    erroInicial ? mensagemDeEntrada(erroInicial) : null,
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Sem sair da página: o email escrito fica lá, e quem vinha de uma ligação
  // não perde o destino por se enganar na palavra-chave.
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErro(null);
    try {
      const r = await signIn("password", { email, password, callbackUrl, redirect: false });
      if (r && !r.error && r.url) {
        // O endereço é o que o servidor devolve, já validado como sendo nosso,
        // e não o `callbackUrl` que veio escrito na barra.
        window.location.href = r.url;
        return;
      }
      setErro(mensagemDeEntrada(r?.error ?? "sem-resposta"));
    } catch {
      setErro(mensagemDeEntrada("sem-resposta"));
    }
    setLoading(false);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {erro ? <Recado tipo="erro">{erro}</Recado> : null}
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          required
          autoComplete="username"
          value={email}
          onChange={(ev) => setEmail(ev.target.value)}
          placeholder="tu@exemplo.pt"
          className="input"
        />
      </div>
      <div>
        <CampoPalavraChave
          id="password"
          label="Palavra-chave"
          autoComplete="current-password"
          value={password}
          onChange={(ev) => setPassword(ev.target.value)}
        />
        <Link
          href="/recuperar"
          className="mt-1 inline-flex min-h-10 items-center text-sm text-marca-tinta underline-offset-4 hover:underline"
        >
          Esqueci-me da palavra-chave
        </Link>
      </div>
      <button type="submit" disabled={loading} className="btn-primary w-full">
        {loading ? "A entrar…" : "Entrar"}
      </button>
    </form>
  );
}
