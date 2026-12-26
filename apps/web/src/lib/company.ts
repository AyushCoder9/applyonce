/** Legal/contact identity shown on public pages. Set these env vars before launch. */
export const COMPANY = {
  name: process.env.NEXT_PUBLIC_LEGAL_ENTITY || "ApplyOnce (legal entity to be registered)",
  address: process.env.NEXT_PUBLIC_LEGAL_ADDRESS || "Registered office address to be published before launch",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@applyonce.in",
  grievanceOfficer: process.env.NEXT_PUBLIC_GRIEVANCE_OFFICER || "Grievance Officer",
  grievanceEmail: process.env.NEXT_PUBLIC_GRIEVANCE_EMAIL || process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "grievance@applyonce.in",
};
