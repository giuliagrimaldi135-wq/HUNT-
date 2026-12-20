// Prada Group's careers platform migrated from jobs.pradagroup.com to 1913 Group.
// Keep legacy support during transition, and recognize the new official host.
export function isPradaGroupCareersHost(origin) {
  try {
    const host = new URL(String(origin)).hostname.toLowerCase();
    return host === "jobs.1913group.com" || host === "jobs.pradagroup.com";
  } catch {
    return false;
  }
}
