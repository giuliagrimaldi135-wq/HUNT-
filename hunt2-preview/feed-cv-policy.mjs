// The opportunity list does not need the OCR text for a structured CV.
export const FEED_CV_COLUMNS = "id,is_default,languages:parsed_profile->languages,education:parsed_profile->education,experience:parsed_profile->experience,projects:parsed_profile->projects,confirmed:parsed_profile->profile_confirmed_by_user,verified_history:parsed_profile->profile_verified_from_user_history";

const fields = ["languages","education","experience","projects"];
const populated = value => Array.isArray(value) ? value.length > 0 : Boolean(value);
export async function resolveFeedCv(row, loadRaw, interpret) {
  const profile = row?.parsed_profile || {};
  const data = Object.fromEntries(fields.map(key => [key, row?.[key] ?? profile[key]]));
  const confirmed = (row?.confirmed ?? profile.profile_confirmed_by_user) === true ||
    (row?.verified_history ?? profile.profile_verified_from_user_history) === true;
  // Confirmed empty fields are a valid answer. Never replace them with OCR guesses.
  if (!row?.id || confirmed || populated(data.education) || populated(data.experience)) return {...data, confirmed};
  try {
    const raw = await loadRaw(row.id);
    const draft = raw ? interpret(raw) : {};
    for (const key of fields) if (!populated(data[key]) && populated(draft?.[key])) data[key] = draft[key];
  } catch {
    // The CV-less/partial feed still works if OCR retrieval temporarily fails.
  }
  return {...data, confirmed};
}
