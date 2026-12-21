import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Look } from "@/components/tutor/avatar";

// The characters, voices and names this learner may choose from, and their current choice.
export async function loadTutorOptions(supabase: SupabaseClient, userId: string) {
  const { data: me } = await supabase
    .from("learners")
    .select("id, first_name, stage_code, tutor_character, tutor_voice, tutor_name, stages(character_set)")
    .eq("auth_user_id", userId)
    .single();
  if (!me) return null;
  const set = (me.stages as unknown as { character_set: string }).character_set;
  const [{ data: characters }, { data: voices }, { data: names }] = await Promise.all([
    supabase.from("tutor_characters").select("code, name, look").eq("character_set", set).eq("is_live", true).order("sort_order"),
    supabase.from("tutor_voices").select("code, label, gender").eq("is_live", true).order("sort_order"),
    supabase.from("tutor_names").select("name, character_set").order("sort_order"),
  ]);
  return {
    learner: me,
    characters: (characters ?? []) as { code: string; name: string; look: Look }[],
    voices: (voices ?? []) as { code: string; label: string; gender: string }[],
    names: (names ?? []).filter((n) => !n.character_set || n.character_set === set).map((n) => n.name as string),
  };
}
