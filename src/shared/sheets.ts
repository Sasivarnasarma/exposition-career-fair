export const sheetColumns = [
  "Registration ID",
  "Reference",
  "Event",
  "Registered at",
  "Full name",
  "Email",
  "Telephone",
  "District",
  "LinkedIn",
  "Portfolio",
  "Institution",
  "Faculty",
  "Degree",
  "Specialization",
  "Academic status",
  "Graduation year",
  "GPA",
  "Career positions",
  "Other career position",
  "First preference",
  "Opportunities",
  "Referral source",
  "Other referral",
  "Accuracy confirmed",
  "Event updates",
  "Privacy agreement",
  "Privacy version",
  "Consent recorded at",
  "Email verified at",
  "Last synced at",
] as const;
export const sheetStates = [
  "PENDING",
  "PROCESSING",
  "SYNCED",
  "FAILED",
] as const;
export function sheetStateLabel(state: string) {
  return (
    (
      {
        PENDING: "Waiting to sync",
        PROCESSING: "Syncing",
        SYNCED: "Up to date",
        FAILED: "Needs attention",
      } as Record<string, string>
    )[state] || "Not queued"
  );
}
