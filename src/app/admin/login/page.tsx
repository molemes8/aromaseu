import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { resolveAdminAuth } from "@/lib/auth/admin";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = {
  title: "Entrar",
};

export default async function AdminLoginPage() {
  const auth = await resolveAdminAuth();

  if (auth.status === "ok") {
    redirect("/admin");
  }

  const initialError =
    auth.status === "forbidden"
      ? "Esta conta não tem permissão para acessar o painel."
      : null;

  return (
    <main className="flex min-h-dvh flex-col justify-center px-5 py-10">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-7 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-oliva-profundo">
            Área restrita
          </p>
          <h1 className="mt-2 font-serif text-3xl text-cafe">Aroma Seu · Painel</h1>
          <p className="mt-2 text-sm text-cafe-suave">
            Acesse para gerenciar produtos, fragrâncias e pedidos da loja.
          </p>
        </div>

        <section className="border border-areia bg-marfim-claro p-6 sm:p-8">
          <LoginForm initialError={initialError} />
        </section>

        <div className="mt-6 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm text-cafe-suave transition-colors hover:text-oliva-profundo"
          >
            Voltar para a vitrine
            <ArrowUpRight size={15} />
          </Link>
        </div>
      </div>
    </main>
  );
}
