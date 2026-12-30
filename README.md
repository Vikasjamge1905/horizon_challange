# Horizon

A two-role demo for the Shree Ganesh Polymers machine loan. Open the extracted Horizon folder in VS Code. Use Python 3.12 and Node 22 or 24.

## Windows PowerShell

In terminal one run these commands from the project root. Copy the environment file only on first setup.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python -m uvicorn api.index:app --reload
```

In terminal two run

```powershell
npm ci
npm run dev
```

Open https://horizonchallange.vercel.app/ and use the same browser for both roles. Start in Collections, check Loan review, then enable sales, balances and debt in Sharing. Leave names off and save. Switch to Lender, ask about top buyers and request bank statements in Decision. Switch back to see the note. Saving consent resets the decision. Each browser stores a random demo case ID.

## Chat

Set GEMINI_API_KEY in .env and restart FastAPI. Set GEMINI_MODEL to a generateContent model available on your account. Only the question goes to Gemini. Avoid entering personal details. Gemini routes questions to five predefined topics. Python renders fixed, source-based answers from permitted fields. Without a key or when the service fails, local keyword routing is visibly labelled. Chat uses the original ₹45 lakh illustration at 12% for five years. Simulator changes are private what-if calculations.

## Verification

Run npm run build and .\.venv\Scripts\python -m unittest test_api. Import Horizon.postman_collection.json into Postman and run the requests in order. The collection has its own case ID. See http://127.0.0.1:8000/docs for the API schema.

ElementTree reads the included fictional XML on startup. Pandas aggregates postings in paise. Annual revenue excludes GST. Open invoices include tax and are matched by customer and reference through 30 November 2026. Days open do not imply delinquency. Net cash movement includes existing repayments. The simulator subtracts a constant reducing-balance EMI from each historical month. It excludes new machine earnings, fees and loan proceeds. This is a sensitivity test, not a forecast.

## GitHub and Vercel

Commit the folder contents including the lockfile and .env.example. Keep .env and database files out of Git. Check permission before publishing the supplied XML. Import the repo into Vercel with the Vite preset and project root here. The Python entry point is api/index.py. Configure DATABASE_URL with a Neon or Supabase PostgreSQL connection string like postgresql+psycopg://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require and add the Gemini variables on the server. Use a database role able to create demo_cases. Redeploy and verify the Postman collection against the deployed origin. Local SQLite state is separate. PostgreSQL and cloud deployment require independent testing.

## Limits

Only fictional data belongs here. The role switcher simulates permissions. Anyone with the case ID can select the owner API. Add authenticated identities, server-side case membership and role checks, rate limits, audit logging and a consent invalidation strategy before using real data. SQLAlchemy persists consent and decisions. Financial records are recalculated from the fixture. The UI is English only. No messages or funds are sent.

Button component adapted from shadcn/ui (MIT, https://github.com/shadcn-ui/ui).
