import Link from "next/link";
import { OAuthButtons } from "@/components/oauth-buttons";
import { Page } from "@/components/ui";
import { SignupForm } from "./signup-form";

export const metadata = { title: "Sign up · Markwise" };

export default function SignupPage() {
  return (
    <Page
      title="Create your account"
      intro="For a parent or guardian setting up a child, or an adult studying for themselves. Children can't sign up on their own."
    >
      <SignupForm />
      <p className="text-center text-sm text-slate-600">or</p>
      <OAuthButtons />
      <p className="text-base">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-indigo-800 underline">
          Log in
        </Link>
      </p>
    </Page>
  );
}
