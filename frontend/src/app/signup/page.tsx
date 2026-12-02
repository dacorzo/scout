import type { Metadata } from "next";
import { SignupFlow } from "./signup-flow";

export const metadata: Metadata = {
  title: "Crea la cuenta de tu empresa · Scout",
};

export default function SignupPage() {
  return <SignupFlow />;
}
