# Crytonix Employee Leave AI Agent (Node.js + Groq)

A learning project that demonstrates an AI agent that chooses tools to answer employee questions about leave balances, holidays, and leave policy. It can prepare a leave request, but it **must obtain explicit employee confirmation before submitting it**.

> **Demo only:** employee records, balances, holidays, policies, and requests are in-memory mock data. This project does not connect to a real HRMS and does not persist data after restart. Do not use it for real employee records without adding authentication, authorization, a real data store, audit logging, and HR approval workflows.

## Features

- Answers leave balance questions using `check_leave_balance`.
- Looks up holidays using `check_holidays`.
- Retrieves leave policy using `get_leave_policy`.
- Prepares and validates a leave request using `prepare_leave_request`.
- Calculates working days, excluding weekends and listed demo holidays.
- Requires the user to type `YES` before the application code submits the prepared request.
- Re-checks balance before submission.
- Uses Groq's OpenAI-compatible API with a configurable model.
- Tool execution is in Node.js; the LLM chooses which tools to call.

## Architecture diagram

```mermaid
flowchart TD
    U[Employee in CLI] --> A[Node.js Agent Loop]
    A --> L[Groq Chat Completions API]
    L -->|tool calls| R[Tool Router]
    R --> B[Check Leave Balance]
    R --> H[Check Holiday Calendar]
    R --> P[Get Leave Policy]
    R --> V[Prepare and Validate Leave Request]
    B --> R
    H --> R
    P --> R
    V --> R
    R -->|tool results| A
    A -->|answer / request summary| U
    U -->|explicit YES| C[Confirmation Gate in CLI]
    C -->|confirmed only| S[Apply Confirmed Leave]
    S --> D[(In-memory Demo Requests)]
    U -->|NO or anything other than YES| X[Cancel Pending Request]
```

### Flow explanation

1. Employee enters a question.
2. The agent sends the conversation and tool definitions to Groq.
3. Groq decides whether to answer directly or call one or more tools.
4. The Node.js tool router executes the requested tool and returns its result to the model.
5. For a leave request, the agent checks relevant information and prepares a validated request.
6. The assistant summarizes the request. The CLI shows the details and asks the employee to type `YES`.
7. Only the CLI confirmation handler can call `applyConfirmedLeave()`. The LLM does not have an `apply_leave` tool, so it cannot submit a request on its own.
8. If the employee types anything other than `YES`, the pending request is cancelled.

## Requirements

- Node.js 20+ recommended (use a currently supported LTS release).
- npm.
- Groq API key from https://console.groq.com/keys.
- Internet access to call Groq.

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Create environment file

Windows PowerShell:

```powershell
Copy-Item .env.example .env
notepad .env
```

Set your key and model:

```dotenv
GROQ_API_KEY=gsk_your_actual_key
GROQ_MODEL=openai/gpt-oss-20b
MOCK_LLM=false
```

Do not commit `.env` or share your API key. `.gitignore` excludes it.

### 3. Start the agent

```bash
npm start
```

The app displays demo employee IDs:
- `E1001` — Arun
- `E1002` — Priya

## Example prompts

Check balance:

```text
What is my leave balance? My employee ID is E1001.
```

Ask policy:

```text
What is the policy for sick leave?
```

Check holidays:

```text
Which holidays are listed in the demo calendar?
```

Request leave:

```text
I am employee E1001. I want annual leave from 2026-12-07 to 2026-12-08 for a personal function.
```

The agent should use tools, prepare a request, and ask for confirmation. Review the details and type `YES` to submit the demo request or `NO` to cancel.

## Tool contracts

| Tool | Purpose | Side effect |
|---|---|---|
| `check_leave_balance` | Read balance for an employee | None |
| `check_holidays` | Read demo holiday calendar | None |
| `get_leave_policy` | Read demo policy | None |
| `prepare_leave_request` | Validate and store a pending request in memory | Does not submit leave |
| `applyConfirmedLeave` | Submit a confirmed demo request and deduct balance | Called by CLI only after explicit `YES` |

## Project structure

```text
employee-leave-ai-agent/
├── src/
│   ├── agent.js          # LLM/tool-calling loop
│   ├── data.js           # Mock employees, balances, holidays, policies
│   ├── index.js          # CLI and explicit confirmation gate
│   └── leave-tools.js    # Tool schemas, validation, tool handlers
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

## Troubleshooting

### `GROQ_API_KEY is missing`
Make sure `.env` is in the project root beside `package.json` and has `GROQ_API_KEY=...`.

### `401 Authentication Error`
Create/check the key in the Groq Console. Do not use an Anthropic or OpenAI key.

### Model unavailable or rate limited
Check currently available model IDs and account limits in the Groq Console. Update `GROQ_MODEL` in `.env` to a model available to your account.

### Tool calls fail
The model must support tool calling through the Groq API. Inspect the terminal's `[Tool]` output and the returned error.

## Production hardening checklist

Before connecting this to a real HR system:
- Authenticate the employee and derive their employee ID from the authenticated session, not model input.
- Enforce authorization and company/tenant boundaries in backend code.
- Use a database and transactional balance checks to avoid race conditions.
- Store confirmation as a server-side, expiring request bound to the employee and exact dates/reason.
- Require confirmation against a summary/hash of the exact request; any changed details require fresh confirmation.
- Add manager approval, audit trail, idempotency keys, retries, rate limiting, and monitoring.
- Use the official HR holiday calendar and policy.
- Validate leave overlaps and company-specific work schedules.
- Never trust LLM output as authorization or policy enforcement.
