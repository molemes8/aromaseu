import type { Metadata } from "next";
import { CategoryGrid } from "@/components/home/CategoryGrid";
import { Hero } from "@/components/home/Hero";
import { PurchaseInfo } from "@/components/home/PurchaseInfo";
import { QuizInvite } from "@/components/home/QuizInvite";

export const metadata: Metadata = {
  title: { absolute: "Aroma Seu — Aromatizadores artesanais" },
  alternates: { canonical: "/" },
};

// Revalidação leve: categorias mudam raramente.
export const revalidate = 300;

export default function HomePage() {
  return (
    <>
      <Hero />
      <CategoryGrid />
      <QuizInvite />
      <PurchaseInfo />
    </>
  );
}
