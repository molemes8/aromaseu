import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";
import { ProductInfoForm } from "@/components/admin/products/ProductInfoForm";
import { requireAdmin } from "@/lib/auth/admin";
import { requireSupabaseAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = {
  title: "Novo Produto",
};

export default async function AdminNovoProdutoPage() {
  await requireAdmin();
  const db = requireSupabaseAdminClient();

  const { data: categories } = await db
    .from("categories")
    .select("id, name, is_active")
    .order("display_order", { ascending: true })
    .order("name", { ascending: true });

  const categoryList = categories ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link
          href="/admin/produtos"
          className="inline-flex items-center gap-1.5 text-sm text-oliva-profundo hover:text-cafe"
        >
          <ArrowLeft size={15} />
          Voltar para Produtos
        </Link>
        <h1 className="mt-2 font-serif text-2xl text-cafe sm:text-3xl">Novo Produto</h1>
        <p className="mt-1 text-sm text-cafe-suave">
          Preencha os dados básicos primeiro para liberar o envio de fotos e o cadastro das variações.
        </p>
      </div>

      {categoryList.length === 0 && (
        <div className="border border-terracota/50 bg-terracota/10 p-4 text-sm text-cafe">
          Você ainda não possui categorias cadastradas.{" "}
          <Link
            href="/admin/categorias"
            className="font-medium text-oliva-profundo underline underline-offset-4"
          >
            Crie uma categoria primeiro
          </Link>{" "}
          antes de cadastrar um produto.
        </div>
      )}

      <ProductInfoForm categories={categoryList} />

      {/* Blocos 2 e 3 bloqueados com explicação clara até salvar o produto */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="border border-dashed border-areia bg-marfim-claro/60 p-5 text-cafe-suave">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
            <Lock size={13} />
            <span>Bloco 2 · Fotos em WebP</span>
          </div>
          <p className="mt-2 text-sm">
            Disponível automaticamente assim que você clicar em{" "}
            <strong className="text-cafe">Criar produto e continuar</strong>.
          </p>
        </div>

        <div className="border border-dashed border-areia bg-marfim-claro/60 p-5 text-cafe-suave">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
            <Lock size={13} />
            <span>Bloco 3 · Variações e Estoque</span>
          </div>
          <p className="mt-2 text-sm">
            Cadastre aromas, volumes (250 ml, 500 ml, 10 ml), preços e estoques na sequência.
          </p>
        </div>
      </div>
    </div>
  );
}
