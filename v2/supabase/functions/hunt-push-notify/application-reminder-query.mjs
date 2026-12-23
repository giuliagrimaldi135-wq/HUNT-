// Fetch recent applications without hiding scheduled interviews and assessments.
// An application may have metadata.step_at but no next_action_at, so filtering on
// next_action_at at the database layer silently loses its interview reminder.
// Keep a strict per-user filter and bounded result size.
export function applicationReminderQuery(client, userId) {
  return client.from("applications")
    .select("id,status,applied_at,next_action_at,metadata,jobs(canonical_title,companies(name))")
    .eq("user_id", userId)
    .order("applied_at", { ascending: false, nullsFirst: false })
    .limit(50);
}
