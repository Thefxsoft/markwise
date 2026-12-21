import { ButtonLink, Card, Notice, Page } from "@/components/ui";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "Dashboard · Markwise" };

const MAX_CHILDREN = 4;

export default async function ParentHome({ searchParams }: PageProps<"/parent">) {
  const { supabase } = await requireRole("parent");
  const { added } = await searchParams;
  const { data: children } = await supabase
    .from("learners")
    .select("id, first_name, year_group, username, stages(name), enrolments(tier, target_grade, courses(name))")
    .order("created_at");

  return (
    <Page title="Your children">
      {added && <Notice tone="info">Child added. They can now log in with their username and PIN.</Notice>}
      {(children ?? []).length === 0 && <p className="text-base text-slate-700">Add your child to get started.</p>}
      {(children ?? []).map((c) => {
        const stage = c.stages as unknown as { name: string } | null;
        const enrolments = (c.enrolments ?? []) as unknown as {
          tier: string | null;
          target_grade: string | null;
          courses: { name: string } | null;
        }[];
        return (
          <Card key={c.id}>
            <h2 className="text-lg font-semibold">{c.first_name}</h2>
            <p className="text-base text-slate-700">
              {stage?.name}, Year {c.year_group} · username <span className="font-mono">{c.username}</span>
            </p>
            {enrolments.map((e, i) => (
              <p key={i} className="text-base text-slate-700">
                {e.courses?.name}
                {e.tier ? `, ${e.tier} tier` : ""}
                {e.target_grade ? `, aiming for ${e.target_grade}` : ""}
              </p>
            ))}
          </Card>
        );
      })}
      {(children ?? []).length < MAX_CHILDREN && <ButtonLink href="/parent/children/new">Add a child</ButtonLink>}
    </Page>
  );
}
