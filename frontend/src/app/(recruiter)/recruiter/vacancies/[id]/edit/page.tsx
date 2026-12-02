import { notFound } from "next/navigation";
import VacancyForm from "@/components/VacancyForm";
import { MOCK_VACANCIES } from "@/lib/mock-data";
import { BLANK_FORM, DRAFT_PROGRESS, vacancyToForm } from "@/lib/vacancy-form";

export default async function EditVacancyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const vacancy = MOCK_VACANCIES.find((v) => v.id === id);
  // Vacancies published by a new account ("n…") live in the browser; the form restores them on mount
  if (!vacancy && /^n[a-z0-9]+$/.test(id)) return <VacancyForm mode="edit" vacancyId={id} initial={BLANK_FORM} />;
  if (!vacancy) notFound();

  // Drafts resume where the recruiter left off; saved progress (if any) is restored client-side
  if (vacancy.status === "draft") {
    const leftOff = DRAFT_PROGRESS[vacancy.id] ?? 1;
    return <VacancyForm mode="draft" vacancyId={vacancy.id} initial={{ ...vacancyToForm(vacancy), step: leftOff }} initialMaxStep={leftOff} />;
  }

  return <VacancyForm mode="edit" vacancyId={vacancy.id} initial={vacancyToForm(vacancy)} />;
}
