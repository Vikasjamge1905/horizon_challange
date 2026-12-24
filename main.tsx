import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  AreaChart,
  Area,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  BarChart,
  Bar,
  Cell,
} from "recharts";
import { Sunrise, Sparkles, ArrowRight, ShieldCheck } from "lucide-react";
import { Button } from "./button";
import "./style.css";

type Point = { month: string; value: number };
type Customer = {
  name: string;
  balance: number;
  days: number;
  sales?: number;
  invoices?: { ref: string; days: number; amount: number }[];
};
const labels = {
  sales: "Monthly sales",
  collections: "Customer balances & bill ages",
  names: "Customer names",
  loan: "Cash flow & existing debt",
};
type Key = keyof typeof labels;
type Permissions = Record<Key, boolean>;
type Report = {
  permissions: Permissions;
  decision?: { status: string; note: string };
  sales?: { total: number; trend: Point[] };
  collections?: { total: number; over90: number; customers: Customer[] };
  loan?: { balance: number; service: number; net: number; months: Point[] };
};
const base = "/api/" + (localStorage.horizon ||= crypto.randomUUID()) + "/";
async function api(path: string, body?: object) {
  const r = await fetch(base + path, {
    method: body ? (path.includes("/chat") ? "POST" : "PUT") : "GET",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw Error("Request failed");
  return r.json();
}
const L = (x: number) =>
  (x < 0 ? "−" : "") + "₹" + (Math.abs(x) / 1e5).toFixed(2) + " L";
const Rs = (x: number) => "₹" + Math.round(x).toLocaleString("en-IN");
function Plot({ points, bars = false }: { points: Point[]; bars?: boolean }) {
  const data = points.map((p) => ({
    month: new Date(p.month + "-01T12:00:00").toLocaleString("en", {
      month: "short",
    }),
    lakh: +(p.value / 1e5).toFixed(2),
  }));
  const axes = (
    <>
      <CartesianGrid vertical={false} stroke="#e6eeed" />
      <XAxis dataKey="month" axisLine={false} tickLine={false} fontSize={11} />
      <YAxis
        width={32}
        axisLine={false}
        tickLine={false}
        fontSize={11}
        domain={bars ? ["auto", "auto"] : [40, 65]}
      />
      <Tooltip />
    </>
  );
  return (
    <ResponsiveContainer width="100%" height={215}>
      {bars ? (
        <BarChart data={data}>
          {axes}
          <Bar dataKey="lakh" radius={4}>
            {data.map((x) => (
              <Cell key={x.month} fill={x.lakh < 0 ? "#db795a" : "#148579"} />
            ))}
          </Bar>
        </BarChart>
      ) : (
        <AreaChart data={data}>
          {axes}
          <Area
            type="linear"
            dataKey="lakh"
            stroke="#00786a"
            strokeWidth={3}
            fill="#d4f3e9"
            dot={{ r: 3, fill: "#00786a" }}
          />
        </AreaChart>
      )}
    </ResponsiveContainer>
  );
}
function Metrics({ items }: { items: [string, number][] }) {
  return (
    <div className="flex flex-wrap gap-3">
      {items.map(([name, v]) => (
        <div key={name} className="flex-1 min-w-36 rounded-xl bg-[#eaf3f0] p-4">
          <p>{name}</p>
          <strong className="text-2xl tracking-tight">{L(v)}</strong>
        </div>
      ))}
    </div>
  );
}
function Simulator({ loan }: { loan: NonNullable<Report["loan"]> }) {
  const [rate, R] = useState(12),
    [years, Y] = useState(5),
    [amount, A] = useState(45);
  const i = rate / 1200,
    emi = (amount * 1e5 * i) / (1 - (1 + i) ** (-12 * years));
  const points = loan.months.map((x) => ({ ...x, value: x.value - emi }));
  return (
    <section>
      <h2>Can the factory cover another EMI?</h2>
      <div className="grid md:grid-cols-2 gap-6">
        <div>
          {(
            [
              ["Amount in lakh", amount, A, 1, 60],
              ["Interest % per year", rate, R, 5, 24],
              ["Years", years, Y, 1, 10],
            ] as const
          ).map(([label, n, set, min, max]) => (
            <label key={label}>
              {label}
              <b className="float-right">{n}</b>
              <input
                type="range"
                value={n}
                min={min}
                max={max}
                onChange={(e) => set(+e.target.value)}
              />
            </label>
          ))}
          <p>Illustration only. The application stays at ₹45 lakh.</p>
        </div>
        <div>
          <Metrics
            items={[
              ["New monthly EMI", emi],
              ["Average left per month", loan.net - emi],
            ]}
          />
          <b className="block mt-3">{Rs(emi)} extra each month</b>
          <p>
            Average cash growth of {L(loan.net)} already includes{" "}
            {Rs(loan.service)} in monthly debt payments on average. Existing
            principal is {L(loan.balance)}.
          </p>
        </div>
      </div>
      <h2 className="mt-6">Cash change after the extra EMI · ₹ lakh</h2>
      <Plot points={points} bars />
      <p>
        {points.filter((x) => x.value < 0).length} of 12 months would have used
        cash reserves. Check bank balances before committing. This replays past
        cash and bank entries with no extra machine income.
      </p>
    </section>
  );
}
function App() {
  const [role, setRole] = useState("owner"),
    [page, go] = useState("Overview"),
    [d, D] = useState<Report>(),
    [draft, P] = useState<Permissions>(),
    [msg, M] = useState(""),
    [q, Q] = useState(""),
    [answer, B] = useState(""),
    [busy, W] = useState(false);
  const owner = role === "owner";
  async function refresh() {
    const report = await api(role);
    D(report);
    P(report.permissions);
  }
  useEffect(() => {
    refresh().catch(() =>
      M("Could not reach FastAPI. Start the server and reload."),
    );
  }, [role]);
  async function save(path: string, body: object) {
    W(true);
    try {
      await api(path, body);
      await refresh();
      B("");
      M("Saved. Switch views to see the update.");
    } catch {
      M("Could not save. Please retry.");
    } finally {
      W(false);
    }
  }
  async function ask(question: string) {
    Q(question);
    W(true);
    B("Checking records…");
    try {
      const a = await api(role + "/chat", { question });
      B(a.answer + " · " + a.mode);
    } catch {
      B("Unable to get an answer. Try again.");
    } finally {
      W(false);
    }
  }
  const s = d?.sales,
    c = d?.collections,
    l = d?.loan,
    customers = [...(c?.customers || [])].sort((a, b) => b.days - a.days);
  const top = [...customers]
    .sort((a, b) => Number(b.sales) - Number(a.sales))
    .slice(0, 3);
  const tabs = [
    "Overview",
    "Collections",
    "Loan review",
    owner ? "Sharing" : "Decision",
    "Ask Horizon",
  ];
  const keys = Object.keys(labels) as Key[];
  return (
    <>
      <header className="bg-white border-b">
        <div className="max-w-6xl m-auto flex justify-between items-center px-4 py-4">
          <b className="flex gap-2 text-xl tracking-tight">
            <Sunrise color="#00836f" size={29} />
            Horizon
          </b>
          <div className="bg-slate-100 rounded-xl p-1">
            {["owner", "lender"].map((x) => (
              <Button
                key={x}
                disabled={busy}
                className="capitalize"
                size="sm"
                variant={role === x ? "default" : "ghost"}
                onClick={() => {
                  if (x !== role) {
                    D(undefined);
                    setRole(x);
                    go("Overview");
                    B("");
                    Q("");
                    M("");
                  }
                }}
              >
                {x}
              </Button>
            ))}
          </div>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-7 space-y-5">
        <small className="uppercase tracking-widest font-bold">
          {owner ? "Mr. Kulkarni • Owner" : "Ms. Iyer • Credit review"} / Demo
        </small>
        <h1 className="text-3xl font-semibold tracking-tight !mt-1">
          Shree Ganesh Polymers
        </h1>
        <p className="!mt-1">
          Chakan, Pune · Dec 2025 – Nov 2026 · Tally export
        </p>
        <nav className="flex gap-1 overflow-x-auto border-b">
          {tabs.map((x) => (
            <button
              key={x}
              className={
                "whitespace-nowrap px-3 py-3 font-medium " +
                (x === page
                  ? "text-teal-800 border-b-2 border-teal-700"
                  : "text-slate-500")
              }
              onClick={() => {
                go(x);
                M("");
              }}
            >
              {x}
            </button>
          ))}
        </nav>
        {msg && <div role="status">{msg}</div>}
        {d && (
          <>
            {d.decision && (
              <section className="bg-amber-50 break-words">
                <b>{d.decision.status}</b> · {d.decision.note}
              </section>
            )}
            {page === "Overview" && (
              <>
                <section className="bg-[#103e40] text-white flex flex-wrap justify-between gap-5 items-center">
                  <div>
                    <div className="text-teal-200 text-sm">
                      Moulding machine · Loan request
                    </div>
                    <div className="text-4xl font-semibold my-2">₹45 lakh</div>
                    {owner
                      ? "Choose which records the lender can review."
                      : keys.filter((k) => d.permissions[k]).length +
                        " of 4 categories shared"}
                  </div>
                  <Button
                    className="bg-[#bcf5d9] text-[#103e40]"
                    onClick={() => go(tabs[3])}
                  >
                    {owner ? "Manage sharing" : "Review decision"}
                    <ArrowRight />
                  </Button>
                </section>
                <Metrics
                  items={[
                    ...(s
                      ? [["Sales before GST", s.total] as [string, number]]
                      : []),
                    ...(c
                      ? [["Unpaid bills", c.total] as [string, number]]
                      : []),
                    ...(l
                      ? [["Loan balance", l.balance] as [string, number]]
                      : []),
                  ]}
                />
                <div className="grid md:grid-cols-[2fr_1fr] gap-4">
                  <section>
                    <h2>Monthly sales · ₹ lakh</h2>
                    {s ? (
                      <>
                        <Plot points={s.trend} />
                        <p>
                          June and July fell below May. August recovered above
                          May. Ask for order records to explain the dip.
                        </p>
                      </>
                    ) : (
                      "Sales have not been shared."
                    )}
                  </section>
                  <section>
                    <h2>{owner ? "Who to call first" : "Review priorities"}</h2>
                    {c ? (
                      customers.slice(0, 3).map((x) => (
                        <div className="py-3 border-b" key={x.name}>
                          <b>{x.name}</b>
                          <p>
                            {L(x.balance)} · oldest bill {x.days} days
                          </p>
                        </div>
                      ))
                    ) : (
                      <p>Request customer balances to check payment risk.</p>
                    )}
                    <Button
                      variant="outline"
                      className="mt-4"
                      onClick={() => go("Collections")}
                    >
                      View collections →
                    </Button>
                  </section>
                </div>
                <Button onClick={() => go("Ask Horizon")}>
                  <Sparkles /> Ask Horizon
                </Button>
              </>
            )}
            {page === "Collections" &&
              (c ? (
                <section>
                  <h2>Open bills · oldest first</h2>
                  <Metrics
                    items={[
                      ["Total including GST", c.total],
                      ["Older than 90 days", c.over90],
                    ]}
                  />
                  <p className="my-4">
                    Age runs from invoice date to 30 Nov 2026. Payment terms are
                    unknown. Balances match sales bills against receipts.
                  </p>
                  {s && (
                    <div className="p-4 bg-amber-50 rounded-xl mb-4">
                      <b>
                        Top three buyers ·{" "}
                        {(
                          (100 * top.reduce((sum, x) => sum + x.sales!, 0)) /
                          s.total
                        ).toFixed(2)}
                        % of sales
                      </b>
                      <p>
                        {top.map((x) => x.name + " " + L(x.sales!)).join(" • ")}
                      </p>
                    </div>
                  )}
                  {customers
                    .filter((x) => x.balance)
                    .map((x) => (
                      <details key={x.name} className="border-t py-4">
                        <summary>
                          <b>{x.name}</b> · {L(x.balance)} · {x.days} days
                        </summary>
                        {x.invoices?.map((i) => (
                          <p key={i.ref}>
                            {i.ref} · {Rs(i.amount)} · {i.days} days
                          </p>
                        ))}
                        {!x.invoices && (
                          <p>
                            Oldest bill age only. Invoice references are
                            private.
                          </p>
                        )}
                        {x.sales !== undefined && (
                          <p>Annual sales {L(x.sales)}</p>
                        )}
                      </details>
                    ))}
                </section>
              ) : (
                <section>Customer balances have not been shared.</section>
              ))}
            {page === "Loan review" &&
              (l ? (
                <Simulator loan={l} />
              ) : (
                <section>
                  Ask for cash flow and existing debt before assessing
                  repayments.
                </section>
              ))}
            {page === "Sharing" && owner && draft && (
              <section>
                <h2>What can Ms. Iyer see?</h2>
                <p>
                  Sharing sales and balances together reveals buyer
                  concentration. Names are optional. Saving resets any earlier
                  decision.
                </p>
                {keys.map((k) => (
                  <label key={k} className="flex gap-3 py-4 border-b">
                    <input
                      type="checkbox"
                      disabled={k === "names" && !draft.collections}
                      checked={draft[k]}
                      onChange={(e) =>
                        P({
                          ...draft,
                          [k]: e.target.checked,
                          ...(k === "collections" && !e.target.checked
                            ? { names: false }
                            : {}),
                        })
                      }
                    />
                    {labels[k]}
                  </label>
                ))}
                <p className="my-4">
                  Preview ·{" "}
                  {keys
                    .filter((k) => draft[k])
                    .map((k) => labels[k])
                    .join(" • ") || "Loan request only"}
                </p>
                <Button disabled={busy} onClick={() => save("consent", draft)}>
                  <ShieldCheck />
                  Save sharing
                </Button>
              </section>
            )}
            {page === "Decision" && !owner && (
              <section>
                <h2>Record credit decision</h2>
                <p>
                  Check the dip in orders, payment terms, recent collections and
                  bank reserves. The owner will see your note.
                </p>
                <form
                  className="space-y-4 mt-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    save(
                      "decision",
                      Object.fromEntries(new FormData(e.currentTarget)),
                    );
                  }}
                >
                  <select name="status" aria-label="Decision">
                    {[
                      "Request information",
                      "Conditional approval",
                      "Approve",
                      "Decline",
                    ].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                  <textarea
                    required
                    maxLength={500}
                    className="block w-full"
                    name="note"
                    placeholder="Explain your decision or request supporting documents"
                  />
                  <Button disabled={busy}>Save decision</Button>
                </form>
              </section>
            )}
            {page === "Ask Horizon" && (
              <section>
                <h2>Ask Horizon</h2>
                <p>
                  Choose a topic or type your question. When enabled, Gemini
                  receives your question for classification. Figures come from
                  the permitted records.
                </p>
                <div className="flex flex-wrap gap-2 my-5">
                  {[
                    "Who should I call?",
                    "Why did sales fall?",
                    "Can we afford the loan?",
                    "Top three buyers?",
                    "What is shared?",
                  ].map((x) => (
                    <Button
                      disabled={busy}
                      variant="outline"
                      key={x}
                      onClick={() => ask(x)}
                    >
                      {x}
                    </Button>
                  ))}
                </div>
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    ask(q);
                  }}
                >
                  <input
                    required
                    maxLength={400}
                    className="min-w-0 flex-1"
                    placeholder="Ask about this application"
                    value={q}
                    onChange={(e) => Q(e.target.value)}
                  />
                  <Button disabled={busy}>Ask</Button>
                </form>
                {answer && (
                  <div
                    aria-live="polite"
                    className="bg-teal-50 p-5 mt-4 rounded-xl"
                  >
                    {answer}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
