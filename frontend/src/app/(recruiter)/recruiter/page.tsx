import { redirect } from "next/navigation";

/** /recruiter has no screen of its own — send people to the Panel. */
export default function RecruiterIndex() {
  redirect("/recruiter/dashboard");
}
