import dotenv from "dotenv";
dotenv.config();

import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { createAgent } from "./agent.js";
import { createToolContext, applyConfirmedLeave, cancelPendingLeave } from "./leave-tools.js";

const rl = readline.createInterface({ input, output });
const askAgent = createAgent();
const history = [];
const context = createToolContext();

console.log("\n=== Crytonix Employee Leave Assistant ===");
console.log("Demo employees: E1001 (Arun), E1002 (Priya)");
console.log("Ask about leave balances, policies, holidays, or request leave.");
console.log("Type 'exit' to quit. Demo data only; no real HR system is connected.\n");

try {
  while (true) {
    const inputText = (await rl.question("You: ")).trim();
    if (!inputText) continue;
    if (["exit", "quit"].includes(inputText.toLowerCase())) break;

    try {
      const answer = await askAgent(
        inputText,
        history,
        context,
        event => {
          if (event.type === "tool_call") {
            console.log(`\n[Tool] ${event.name}`);
          }
        }
      );

      console.log(`\nAssistant: ${answer}\n`);

      if (context.pendingLeave?.status === "awaiting_confirmation") {
        const p = context.pendingLeave;
        console.log("----- Leave request awaiting confirmation -----");
        console.log(`Employee: ${p.employeeName} (${p.employeeId})`);
        console.log(`Type: ${p.leaveType}`);
        console.log(`Dates: ${p.startDate} to ${p.endDate}`);
        console.log(`Working days: ${p.workingDays}`);
        console.log(`Reason: ${p.reason}`);
        console.log("Nothing has been submitted yet.");

        const confirmation = (await rl.question("Apply this leave request now? Type YES to confirm, or NO to cancel: "))
          .trim().toUpperCase();

        if (confirmation === "YES") {
          const result = applyConfirmedLeave(context);
          console.log(`\nSubmission result: ${JSON.stringify(result, null, 2)}\n`);
          history.push({
            role: "assistant",
            content: result.success
              ? `The employee explicitly confirmed. The demo request ${result.request.requestId} was submitted.`
              : `The request was not submitted: ${result.error}`
          });
        } else {
          cancelPendingLeave(context);
          console.log("\nRequest cancelled. No leave was submitted.\n");
          history.push({
            role: "assistant",
            content: "The employee declined confirmation. The leave request was cancelled and not submitted."
          });
        }
      }
    } catch (error) {
      console.error("\nAgent error:", error.message);
      if (error.status) console.error("HTTP status:", error.status);
      console.log("Check your GROQ_API_KEY, model name, and network connection.\n");
    }
  }
} finally {
  rl.close();
}
