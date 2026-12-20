export function inactiveMatchRows(existingMatches, activeJobIds, activeUserIds) {
  const activeJobs = new Set([...activeJobIds].map(String));
  const activeUsers = new Set([...activeUserIds].map(String));
  return (existingMatches || []).filter(row =>
    row && activeUsers.has(String(row.user_id)) && !activeJobs.has(String(row.job_id))
  );
}
