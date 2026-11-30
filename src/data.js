// Demo data only. Replace these arrays/functions with your HRMS/database integration.
export const employees = {
  E1001: { id: "E1001", name: "Arun", leaveBalance: { annual: 12, sick: 6, casual: 4 } },
  E1002: { id: "E1002", name: "Priya", leaveBalance: { annual: 8, sick: 5, casual: 3 } }
};

export const holidays = [
  { date: "2026-01-01", name: "New Year's Day" },
  { date: "2026-01-14", name: "Pongal" },
  { date: "2026-01-26", name: "Republic Day" },
  { date: "2026-08-15", name: "Independence Day" },
  { date: "2026-10-02", name: "Gandhi Jayanti" },
  { date: "2026-12-25", name: "Christmas" }
];

export const leavePolicy = {
  annual: "Annual leave: request at least 3 calendar days in advance where possible. Manager approval is required.",
  sick: "Sick leave: notify your manager as soon as possible. Supporting documentation may be required for extended absences.",
  casual: "Casual leave: request at least 1 calendar day in advance where possible. Manager approval is required.",
  general: "Leave requests are subject to balance and manager approval. Weekends are excluded from working-day calculations. This demo does not submit requests to a real HR system."
};

export const leaveRequests = [];

export function getEmployee(employeeId) {
  return employees[employeeId.toUpperCase()] ?? null;
}
