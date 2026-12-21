import { Page } from "@/components/ui";
import { StudentLoginForm } from "./student-login-form";

export const metadata = { title: "Student log in · Markwise" };

export default function StudentLoginPage() {
  return (
    <Page title="Student log in" intro="Use the username and PIN your parent set up for you.">
      <StudentLoginForm />
    </Page>
  );
}
