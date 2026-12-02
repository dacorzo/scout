import { notFound, redirect } from "next/navigation";
import { MOCK_CANDIDATES } from "@/lib/mock-data";
import { candidateHref } from "@/lib/candidate-stages";

/**
 * Shareable link to a candidate. Their profile lives on the vacancy board (it opens
 * the modal, DocReview or full profile depending on their stage), so send them there.
 */
export default async function CandidatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!MOCK_CANDIDATES.some((c) => c.id === id)) notFound();
  redirect(candidateHref(id));
}
