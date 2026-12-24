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
import {
  Sunrise,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  LayoutDashboard,
  ReceiptText,
  Landmark,
  Share2,
  MessageCircle,
  TrendingUp,
  Wallet,
  Clock3,
  Menu,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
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
function Metrics({ items }: { items: [string, number, LucideIcon?][] }) {
  return (
    <div className="metric-grid">
      {items.map(([name, v, Icon = Wallet]) => (
        <div key={name} className="metric-card">
          <div className="metric-icon">
            <Icon size={19} aria-hidden="true" />
          </div>
          <p>{name}</p>
          <strong>{L(v)}</strong>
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
    [busy, W] = useState(false),
    [menuOpen, setMenuOpen] = useState(false),
    [assistantOpen, setAssistantOpen] = useState(false);
  const owner = role === "owner";
  const quickQuestions = owner
    ? [
        "Who should I call about unpaid bills?",
        "How are my sales trending?",
        "Can I afford the new EMI?",
        "What information am I sharing?",
      ]
    : [
        "Which shared unpaid bills are oldest?",
        "How dependent are sales on top buyers?",
        "Can cash flow support the requested loan?",
        "What records has the owner shared?",
      ];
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
  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);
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
    setAssistantOpen(true);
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
    { label: "Overview", Icon: LayoutDashboard },
    { label: "Collections", Icon: ReceiptText },
    { label: "Loan review", Icon: Landmark },
    { label: owner ? "Sharing" : "Decision", Icon: owner ? Share2 : ShieldCheck },
    { label: "Ask Horizon", Icon: MessageCircle },
  ];
  const keys = Object.keys(labels) as Key[];
  return (
    <>
      <header className="app-header">
        <div className="header-inner">
          <div className="brand-group">
            <button
              className="menu-toggle"
              type="button"
              aria-label={menuOpen ? "Close dashboard menu" : "Open dashboard menu"}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <Menu size={20} aria-hidden="true" />
            </button>
            <a
              className="brand"
              href="#"
              onClick={(e) => {
                e.preventDefault();
                go("Overview");
              }}
            >
              <span className="brand-mark">
                <Sunrise size={21} aria-hidden="true" />
              </span>
              <span>
                <b>Horizon</b>
                <small>BUSINESS FINANCE</small>
              </span>
            </a>
          </div>
          <div
            className="role-control"
            role="group"
            aria-label="Switch dashboard role"
          >
            <span className="role-label">Viewing as</span>
            {["owner", "lender"].map((x) => (
              <Button
                key={x}
                disabled={busy}
                className="capitalize"
                size="sm"
                variant={role === x ? "default" : "ghost"}
                aria-pressed={role === x}
                onClick={() => {
                  if (x !== role) {
                    D(undefined);
                    setRole(x);
                    go("Overview");
                    B("");
                    Q("");
                    M("");
                    setMenuOpen(false);
                    setAssistantOpen(false);
                  }
                }}
              >
                {x}
              </Button>
            ))}
          </div>
        </div>
      </header>
      {menuOpen && (
        <>
          <button
            className="sidebar-backdrop"
            type="button"
            aria-label="Close dashboard menu"
            onClick={() => setMenuOpen(false)}
          />
          <aside
            className="dashboard-sidebar"
            id="dashboard-sidebar"
            aria-label="Dashboard menu"
          >
            <div className="sidebar-heading">
              <div>
                <span className="section-kicker">NAVIGATION</span>
                <b>Workspace</b>
              </div>
              <button
                type="button"
                className="sidebar-close"
                aria-label="Close dashboard menu"
                onClick={() => setMenuOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <nav className="sidebar-nav" aria-label="Dashboard sections">
              {tabs.map(({ label, Icon }) => (
                <button
                  key={label}
                  type="button"
                  className={"nav-item " + (label === page ? "active" : "")}
                  aria-current={label === page ? "page" : undefined}
                  onClick={() => {
                    go(label);
                    M("");
                    setMenuOpen(false);
                  }}
                >
                  <Icon size={18} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </nav>
            <div className="sidebar-footer">
              <span className="demo-badge"><span /> DEMO WORKSPACE</span>
            </div>
          </aside>
        </>
      )}
      <main className="dashboard-shell">
        <div className="page-intro">
          <div>
            <div className="eyebrow">
              {owner ? "OWNER WORKSPACE" : "LENDER WORKSPACE"}
              <span className="demo-badge">
                <span /> DEMO DATA
              </span>
            </div>
            <h1>Shree Ganesh Polymers</h1>
            <p>
              Chakan, Pune <span>·</span> Dec 2025 – Nov 2026 <span>·</span>{" "}
              Tally export
            </p>
          </div>
          <div className="profile-chip">
            <span className="avatar">{owner ? "MK" : "MI"}</span>
            <span>
              <b>{owner ? "Mr. Kulkarni" : "Ms. Iyer"}</b>
              <small>{owner ? "Business owner" : "Credit reviewer"}</small>
            </span>
          </div>
        </div>
        {msg && <div className="status-message" role="status">{msg}</div>}
        {d && (
          <>
            {d.decision && (
              <section className="decision-banner break-words">
                <b>{d.decision.status}</b> · {d.decision.note}
              </section>
            )}
            {page === "Overview" && (
              <>
                <section className="loan-banner">
                  <div className="loan-copy">
                    <span className="loan-kicker"><Landmark size={15} /> MACHINE FINANCE REQUEST</span>
                    <div className="loan-amount">₹45 lakh</div>
                    <p>{owner
                      ? "Choose which business records the lender can review."
                      : `${keys.filter((k) => d.permissions[k]).length} of 4 information categories shared`}</p>
                  </div>
                  <div className="loan-action">
                    <span>Equipment purchase</span>
                    <Button className="loan-button" onClick={() => go(tabs[3].label)}>
                      {owner ? "Manage sharing" : "Review decision"} <ArrowRight />
                    </Button>
                  </div>
                </section>
                <Metrics
                  items={[
                    ...(s
                      ? [["Sales before GST", s.total, TrendingUp] as [string, number, typeof Wallet]]
                      : []),
                    ...(c
                      ? [["Unpaid bills", c.total, ReceiptText] as [string, number, typeof Wallet]]
                      : []),
                    ...(l
                      ? [["Loan balance", l.balance, Landmark] as [string, number, typeof Wallet]]
                      : []),
                  ]}
                />
                <div className="overview-grid">
                  <section className="dashboard-card">
                    <div className="card-heading">
                      <div><span className="section-kicker">REVENUE</span><h2>Monthly sales</h2></div>
                      <span className="chart-unit">₹ lakh</span>
                    </div>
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
                  <section className="dashboard-card priority-card">
                    <div className="card-heading">
                      <div><span className="section-kicker">{owner ? "COLLECTIONS" : "CREDIT REVIEW"}</span><h2>{owner ? "Who to follow up" : "Review priorities"}</h2></div>
                      <span className="priority-icon">
                        <Clock3 size={18} />
                      </span>
                    </div>
                    {c ? (
                      customers.slice(0, 3).map((x) => (
                        <div className="priority-row" key={x.name}>
                          <span className="priority-avatar">{x.name.slice(0, 1)}</span>
                          <div className="priority-detail">
                            <b>{x.name}</b>
                            <p>Oldest bill · {x.days} days</p>
                          </div>
                          <strong>{L(x.balance)}</strong>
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
                      View all collections <ArrowRight size={16} />
                    </Button>
                  </section>
                </div>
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
                <h2>Ask Horizon AI</h2>
                <p>
                  Try a suggested {owner ? "owner" : "lender"} question or type
                  your own. When enabled, Gemini classifies your question;
                  figures come from the records available to this role.
                </p>
                <div className="flex flex-wrap gap-2 my-5">
                  {quickQuestions.map((x) => (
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
      {page === "Overview" && d && (
        <div className="assistant-dock">
          <section
            className="assistant-panel"
            id="assistant-quick-questions"
            aria-label="Horizon AI quick questions"
            hidden={!assistantOpen}
          >
            <div className="assistant-panel-heading">
              <span className="assistant-icon">
                <Sparkles size={17} />
              </span>
              <div>
                <b>Ask Horizon AI</b>
                <small>
                  {owner ? "Business owner" : "Credit reviewer"} · suggested
                  questions
                </small>
              </div>
              <button
                type="button"
                className="sidebar-close"
                aria-label="Close suggested questions"
                onClick={() => setAssistantOpen(false)}
              >
                <X size={17} />
              </button>
            </div>
            <div className="assistant-questions">
              {quickQuestions.map((question) => (
                <button
                  key={question}
                  type="button"
                  disabled={busy}
                  onClick={() => ask(question)}
                >
                  {question}
                  <ArrowRight size={14} />
                </button>
              ))}
            </div>
            {answer && (
              <p className="assistant-answer" aria-live="polite">
                {answer}
              </p>
            )}
            <button
              className="assistant-full-link"
              type="button"
              onClick={() => {
                go("Ask Horizon");
                setAssistantOpen(false);
              }}
            >
              Ask a different question <ArrowRight size={14} />
            </button>
          </section>
          <button
            className="assistant-launcher"
            type="button"
            aria-expanded={assistantOpen}
            aria-controls="assistant-quick-questions"
            onClick={() => setAssistantOpen((open) => !open)}
          >
            <Sparkles size={18} aria-hidden="true" />
            Ask Horizon AI
            <span className="assistant-launcher-hint">
              {owner ? "Owner" : "Lender"}
            </span>
          </button>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
