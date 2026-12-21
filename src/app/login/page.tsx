import Link from "next/link";
import { OAuthButtons } from "@/components/oauth-buttons";
import { ButtonLink, Page } from "@/components/ui";
import { LoginForm } from "./login-form";

export const metadata = { title: "Log in · Markwise" };

export default function LoginPage() {
  return (
    <Page title="Log in" intro="Parents and adult learners log in here.">
      <LoginForm />
      <p className="text-center text-sm text-slate-600">or</p>
      <OAuthButtons />
      <ButtonLink href="/student/login" variant="secondary">
        I&apos;m a student with a PIN
      </ButtonLink>
      <p className="text-base">
        New to Markwise?{" "}
        <Link href="/signup" className="font-semibold text-indigo-800 underline">
          Create an account
        </Link>
      </p>
    </Page>
  );
}
