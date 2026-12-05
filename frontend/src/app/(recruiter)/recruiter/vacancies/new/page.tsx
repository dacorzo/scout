import { Suspense } from "react";
import VacancyForm from "@/components/VacancyForm";

export default function NewVacancyPage() {
  return (
    <Suspense fallback={null}>
      <VacancyForm />
    </Suspense>
  );
}
