import { employees, holidays, leavePolicy, leaveRequests, getEmployee } from "./data.js";

const VALID_TYPES = new Set(["annual", "sick", "casual"]);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseDate(value) {
  if (!DATE_RE.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

function workingDays(startDate, endDate) {
  const start = parseDate(startDate);
  const end = parseDate(endDate);
  if (!start || !end || start > end) return 0;
  let count = 0;
  for (const d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const day = d.getUTCDay();
    const iso = d.toISOString().slice(0, 10);
    if (day !== 0 && day !== 6 && !holidays.some(h => h.date === iso)) count++;
  }
  return count;
}

export const toolDefinitions = [
  {
    type: "function",
    function: {
      name: "check_leave_balance",
      description: "Check the employee's remaining leave balance by type.",
      parameters: {
        type: "object",
        properties: {
          employee_id: { type: "string", description: "Employee ID such as E1001" },
          leave_type: { type: "string", enum: ["annual", "sick", "casual", "all"] }
        },
        required: ["employee_id", "leave_type"],
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "check_holidays",
      description: "List public holidays between two dates, or list all demo holidays if dates are omitted.",
      parameters: {
        type: "object",
        properties: {
          start_date: { type: "string", description: "Optional YYYY-MM-DD" },
          end_date: { type: "string", description: "Optional YYYY-MM-DD" }
        },
        required: [],
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "get_leave_policy",
      description: "Retrieve leave policy for a leave type or general rules.",
      parameters: {
        type: "object",
        properties: {
          leave_type: { type: "string", enum: ["annual", "sick", "casual", "general"] }
        },
        required: ["leave_type"],
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "prepare_leave_request",
      description: "Validate and prepare a leave request for the user to review. This does NOT apply or submit leave. Always use this before asking the user to confirm.",
      parameters: {
        type: "object",
        properties: {
          employee_id: { type: "string" },
          leave_type: { type: "string", enum: ["annual", "sick", "casual"] },
          start_date: { type: "string", description: "YYYY-MM-DD" },
          end_date: { type: "string", description: "YYYY-MM-DD" },
          reason: { type: "string" }
        },
        required: ["employee_id", "leave_type", "start_date", "end_date", "reason"],
        additionalProperties: false
      }
    }
  }
];

export function createToolContext() {
  return { pendingLeave: null };
}

export async function runTool(name, args, context) {
  switch (name) {
    case "check_leave_balance": {
      const employee = getEmployee(args.employee_id);
      if (!employee) return { error: `Employee ${args.employee_id} was not found in demo data.` };
      if (args.leave_type === "all") return { employee_id: employee.id, balances: employee.leaveBalance };
      return { employee_id: employee.id, leave_type: args.leave_type, remaining_days: employee.leaveBalance[args.leave_type] ?? 0 };
    }
    case "check_holidays": {
      const { start_date, end_date } = args;
      if (start_date && end_date && (!parseDate(start_date) || !parseDate(end_date) || start_date > end_date)) {
        return { error: "Please provide valid dates in YYYY-MM-DD format, with start_date on or before end_date." };
      }
      const results = holidays.filter(h =>
        (!start_date || h.date >= start_date) && (!end_date || h.date <= end_date)
      );
      return { holidays: results, note: "Demo holiday calendar only; confirm with your HR team for official dates." };
    }
    case "get_leave_policy": {
      return { leave_type: args.leave_type, policy: leavePolicy[args.leave_type] ?? leavePolicy.general };
    }
    case "prepare_leave_request": {
      const employee = getEmployee(args.employee_id);
      if (!employee) return { error: `Employee ${args.employee_id} was not found in demo data.` };
      if (!VALID_TYPES.has(args.leave_type)) return { error: "Invalid leave type." };
      if (!parseDate(args.start_date) || !parseDate(args.end_date) || args.start_date > args.end_date) {
        return { error: "Dates must be valid YYYY-MM-DD dates and start_date must not be after end_date." };
      }
      const days = workingDays(args.start_date, args.end_date);
      if (days < 1) return { error: "The selected range contains no working days. Please choose another date range." };
      const balance = employee.leaveBalance[args.leave_type] ?? 0;
      if (days > balance) return { error: `Insufficient balance: requested ${days} working day(s), available ${balance}.` };
      context.pendingLeave = {
        employeeId: employee.id,
        employeeName: employee.name,
        leaveType: args.leave_type,
        startDate: args.start_date,
        endDate: args.end_date,
        workingDays: days,
        reason: args.reason,
        status: "awaiting_confirmation"
      };
      return {
        valid: true,
        confirmation_required: true,
        request: context.pendingLeave,
        message: "This is only a prepared request. Nothing has been submitted. Show these details and ask the employee to explicitly confirm before applying."
      };
    }
    default:
      return { error: `Unknown tool: ${name}` };
  }
}

// Called by the CLI only after an explicit yes from the employee.
// The model cannot call this function directly.
export function applyConfirmedLeave(context) {
  const pending = context.pendingLeave;
  if (!pending || pending.status !== "awaiting_confirmation") {
    return { error: "No leave request is awaiting confirmation. Nothing was submitted." };
  }

  const employee = getEmployee(pending.employeeId);
  if (!employee) return { error: "Employee not found." };

  // Re-check balance at submission time.
  const balance = employee.leaveBalance[pending.leaveType] ?? 0;
  if (pending.workingDays > balance) {
    context.pendingLeave = null;
    return { error: "Leave balance changed and is no longer sufficient. Nothing was submitted." };
  }

  const request = {
    requestId: `LR${String(leaveRequests.length + 1).padStart(4, "0")}`,
    ...pending,
    status: "submitted_demo",
    submittedAt: new Date().toISOString()
  };
  leaveRequests.push(request);
  employee.leaveBalance[pending.leaveType] -= pending.workingDays;
  context.pendingLeave = null;

  return {
    success: true,
    message: "Demo leave request submitted. No real HR system was contacted.",
    request
  };
}

export function cancelPendingLeave(context) {
  context.pendingLeave = null;
}
