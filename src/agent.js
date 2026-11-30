import OpenAI from "openai";
import { toolDefinitions, runTool } from "./leave-tools.js";

const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-20b";
const SYSTEM_PROMPT = `You are a helpful employee leave assistant.
You answer questions about leave balances, holidays, and leave policy using tools whenever relevant.
For leave applications, collect employee ID, leave type, start date, end date, and reason.
Use tools to check balance and relevant policy/holidays before preparing a request.
Never claim leave has been applied when it has only been prepared.
After prepare_leave_request succeeds, clearly summarize employee, leave type, dates, working days, reason, and say it has NOT been submitted yet and requires explicit confirmation.
Never invent policy, balances, holidays, or request IDs. Dates must be YYYY-MM-DD.`;

export function createAgent() {
  if (!process.env.GROQ_API_KEY) {
    throw new Error("GROQ_API_KEY is missing. Copy .env.example to .env and add your key.");
  }

  const client = new OpenAI({
    apiKey: process.env.GROQ_API_KEY,
    baseURL: "https://api.groq.com/openai/v1"
  });

  return async function askAgent(userMessage, history, context, onEvent = () => {}) {
    history.push({ role: "user", content: userMessage });

    for (let step = 1; step <= 8; step++) {
      onEvent({ type: "thinking", step });

      const response = await client.chat.completions.create({
        model: MODEL,
        messages: [{ role: "system", content: SYSTEM_PROMPT }, ...history],
        tools: toolDefinitions,
        tool_choice: "auto",
        max_completion_tokens: 1200
      });

      const message = response.choices?.[0]?.message;
      if (!message) throw new Error("The model returned an empty response.");

      const toolCalls = message.tool_calls ?? [];
      if (toolCalls.length === 0) {
        const answer = message.content || "I couldn't generate a response. Please try again.";
        history.push({ role: "assistant", content: answer });
        return answer;
      }

      history.push({
        role: "assistant",
        content: message.content ?? null,
        tool_calls: toolCalls
      });

      for (const call of toolCalls) {
        const name = call.function.name;
        let args;
        try {
          args = JSON.parse(call.function.arguments || "{}");
        } catch {
          history.push({
            role: "tool",
            tool_call_id: call.id,
            content: JSON.stringify({ error: "Tool arguments were invalid JSON." })
          });
          continue;
        }

        onEvent({ type: "tool_call", step, name, input: args });
        const result = await runTool(name, args, context);
        onEvent({ type: "tool_result", step, name, result });

        history.push({
          role: "tool",
          tool_call_id: call.id,
          content: JSON.stringify(result)
        });
      }
    }

    return "I reached the maximum number of steps. Please narrow the request and try again.";
  };
}
