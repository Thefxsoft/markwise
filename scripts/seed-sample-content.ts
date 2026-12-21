// Loads the sample "Adding and subtracting fractions" topic into a dev or test
// Supabase project so you can try a lesson. Not for production: real content
// is written and checked by teachers in /admin.
//
//   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
//     npm run seed:sample -- <author admin user id> <checker admin user id>
import { createClient } from "@supabase/supabase-js";
import { SAMPLE_TOPIC as T } from "./tutor-eval/sample-content";

async function main() {
  const [author, checker] = process.argv.slice(2);
  if (!author || !checker || author === checker) {
    throw new Error("Pass two different admin user ids: the author and the checker.");
  }
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
  const { data: course } = await db.from("courses").select("id").eq("name", "GCSE Maths (AQA)").single();
  if (!course) throw new Error("Course GCSE Maths (AQA) not found. Run the migrations first.");

  const { data: topic, error } = await db
    .from("topics")
    .upsert(
      { course_id: course.id, stage_code: "gcse", spec_ref: T.spec_ref, title: T.title, tiers: ["foundation", "higher"], status: "live" },
      { onConflict: "course_id,spec_ref" },
    )
    .select("id")
    .single();
  if (error || !topic) throw error ?? new Error("Topic not saved");

  await db.from("content_items").delete().eq("topic_id", topic.id);
  await db.from("questions").delete().eq("topic_id", topic.id);
  const checked = { status: "live", author_id: author, checker_id: checker, checked_at: new Date().toISOString(), stage_code: "gcse", topic_id: topic.id };

  const items = [
    { kind: "explanation_first", body: T.explanation_first },
    { kind: "explanation_revision", body: T.explanation_revision },
    ...T.worked_examples.map((w, i) => ({ kind: "worked_example", title: w.title, body: w.body, sort_order: i })),
    ...T.common_mistakes.map((m, i) => ({ kind: "common_mistake", title: m.title, body: m.body, correction: m.correction, sort_order: i })),
  ].map((x) => ({ ...x, ...checked }));
  const r1 = await db.from("content_items").insert(items);
  if (r1.error) throw r1.error;

  const qs = T.questions.map((q) => ({
    difficulty: q.difficulty,
    body: q.body,
    answer: q.answer,
    solution: q.solution,
    hints: q.hints,
    marks: q.marks,
    mark_scheme: q.mark_scheme,
    ...checked,
  }));
  const r2 = await db.from("questions").insert(qs);
  if (r2.error) throw r2.error;
  console.log(`Loaded ${T.title}: ${items.length} content items and ${qs.length} questions.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
