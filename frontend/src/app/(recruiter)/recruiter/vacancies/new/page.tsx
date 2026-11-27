import VacancyForm from "@/components/VacancyForm";
import { DEFAULT_FORM } from "@/lib/vacancy-form";

export default function NewVacancyPage() {
  return <VacancyForm mode="create" initial={DEFAULT_FORM} />;
}
