import { Notice, Page } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { coursesForStage, loadCatalogue, yearsFor } from "@/lib/catalogue";
import { AddChildForm, type StageOption } from "./add-child-form";

export const metadata = { title: "Add a child · Markwise" };

export default async function AddChildPage() {
  const { supabase } = await requireRole("parent");
  const { stages, courses } = await loadCatalogue(supabase);
  const options: StageOption[] = stages
    .filter((s) => s.account_model === "parent_holds")
    .map((s) => ({ code: s.code, name: s.name, years: yearsFor(s), courses: coursesForStage(s, courses) }))
    .filter((s) => s.courses.length > 0);

  return (
    <Page title="Add your child" intro="You can add up to 4 children. You can change these details later.">
      {options.length ? <AddChildForm stages={options} /> : <Notice tone="info">No courses are open yet.</Notice>}
    </Page>
  );
}
