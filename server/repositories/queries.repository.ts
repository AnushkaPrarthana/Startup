import { supabase } from "@/server/db/supabase";

export async function getStudentThinkingStyle(userId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("student_model")
    .select("thinking_style")
    .eq("user_id", userId);

  if (error || !data || data.length === 0) {
    return null;
  }
  // Return the first non-null thinking style if available
  const style = data.find((m) => m.thinking_style)?.thinking_style;
  return style ?? null;
}

export async function getMasteredConceptIds(userId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from("student_model")
    .select("concept_id")
    .eq("user_id", userId)
    .gt("mastery_probability", 0.8);

  if (error || !data) {
    return [];
  }
  return data.map((m: { concept_id: string }) => m.concept_id);
}
