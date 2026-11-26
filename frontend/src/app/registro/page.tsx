import type { Metadata } from "next";
import { SignUpScreen } from "./sign-up-screen";

export const metadata: Metadata = {
  title: "Crea tu cuenta · Scout",
};

export default function RegistroPage() {
  return <SignUpScreen />;
}
