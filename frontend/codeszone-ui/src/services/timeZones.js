// Time zones offered when scheduling an assessment. One list for the create form and the reschedule form.
// Some browsers report India as "Asia/Calcutta"; it is the same zone as "Asia/Kolkata", so both are accepted.
export const LOCAL_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

export const ZONES = [...new Set([LOCAL_ZONE, "Asia/Kolkata", "UTC", ...(Intl.supportedValuesOf?.("timeZone") || [])])];

/** The list for a dropdown, always including the value currently saved even if the browser does not list it. */
export const zoneOptions = (current) => [...new Set([current, ...ZONES])].filter(Boolean);
