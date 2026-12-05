import { Suspense } from "react";
import { notFound } from "next/navigation";
import VacancyForm from "@/components/VacancyForm";

/** Editar una vacante real de la empresa o seguir un borrador: el formulario la pide al backend. */
export default async function EditVacancyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();
  return (
    <Suspense fallback={null}>
      <VacancyForm id={Number(id)} />
    </Suspense>
  );
}
