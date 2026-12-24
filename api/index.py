import os, re
from typing import Literal
from uuid import UUID
import httpx
from dotenv import load_dotenv
from fastapi import FastAPI
from pydantic import BaseModel, Field
from sqlalchemy import create_engine, MetaData, Table, Column, String, JSON, select
from sqlalchemy.pool import NullPool
from .finance import calculate

load_dotenv()
app = FastAPI(title="Horizon")
url = os.getenv("DATABASE_URL", "sqlite:///./horizon.db").replace(
    "postgresql://", "postgresql+psycopg://", 1
)
engine = create_engine(url, poolclass=NullPool)
meta = MetaData()
cases = Table(
    "demo_cases", meta, Column("id", String, primary_key=True), Column("state", JSON)
)
meta.create_all(engine)
data = calculate()
Role = Literal["owner", "lender"]


class Consent(BaseModel):
    sales: bool = False
    collections: bool = False
    names: bool = False
    loan: bool = False


class Decision(BaseModel):
    status: Literal["Request information", "Conditional approval", "Decline", "Approve"]
    note: str = Field(min_length=1, max_length=500)


def state(case, change=None):
    query = cases.c.id == str(case)
    with engine.begin() as db:
        row = db.scalar(select(cases.c.state).where(query))
        s = row or {"permissions": Consent().model_dump(), "decision": None}
        if change:
            s.update(change)
            db.execute(
                cases.update().where(query).values(state=s)
                if row
                else cases.insert().values(id=str(case), state=s)
            )
        return s


@app.put("/api/{case}/consent")
def share(case: UUID, body: Consent):
    if not body.collections:
        body.names = False
    return state(case, {"permissions": body.model_dump(), "decision": None})


@app.put("/api/{case}/decision")
def decide(case: UUID, body: Decision):
    return state(case, {"decision": body.model_dump()})


@app.get("/api/{case}/{role}")
def report(case: UUID, role: Role):
    s = state(case)
    p = s["permissions"]
    result = {k: v for k, v in data.items() if role == "owner" or p[k]}
    if "collections" in result and role == "lender":
        # Customer sales require sales consent. Invoice IDs remain private.
        customers = []
        for number, x in enumerate(
            sorted(data["collections"]["customers"], key=lambda row: -row["days"]), 1
        ):
            item = dict(
                name=x["name"] if p["names"] else f"Buyer {number:02}",
                balance=x["balance"],
                days=x["days"],
            )
            if p["sales"]:
                item["sales"] = x["sales"]
            customers.append(item)
        result["collections"] = {
            **result["collections"],
            "customers": sorted(customers, key=lambda x: -x["days"]),
        }
    return {**s, **result}


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=400)


def intent(q):
    key = os.getenv("GEMINI_API_KEY")
    if key:
        try:
            model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
            prompt = (
                "Classify this business question. Return exactly one word: sales (trend), loan (cash and EMI), concentration (top buyers), collections (unpaid bills), sharing (permissions), unknown. Question: "
                + q
            )
            res = httpx.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
                headers={"x-goog-api-key": key},
                json={"contents": [{"parts": [{"text": prompt}]}]},
                timeout=10,
            )
            topic = (
                res.raise_for_status()
                .json()["candidates"][0]["content"]["parts"][0]["text"]
                .lower()
                .strip()
            )
            if topic in (
                "sales",
                "loan",
                "concentration",
                "collections",
                "sharing",
                "unknown",
            ):
                return topic, "Gemini"
        except (httpx.HTTPError, KeyError, IndexError, ValueError):
            pass
    for k, pattern in {
        "sharing": "share|permission",
        "concentration": "top|depend|concentr",
        "collections": "call|owe me|outstanding|unpaid|late|collect|receiv",
        "sales": "sale|june|july|revenue",
        "loan": "cash|loan|emi|debt|afford|borrow|owe",
    }.items():
        if re.search(pattern, q.lower()):
            return k, "Local rules"
    return "unknown", "Local rules"


@app.post("/api/{case}/{role}/chat")
def chat(case: UUID, role: Role, body: Question):
    topic, mode = intent(body.question)
    r = report(case, role)

    def lakh(x):
        return f"₹{x/100000:.2f} lakh"

    a = "Ask about sales trends, pending bills, top buyers, loan payments or sharing."
    if topic == "sharing":
        a = (
            "Shared categories — "
            + (", ".join(k for k, v in r["permissions"].items() if v) or "none")
            + ". Invoice references stay private."
        )
    elif topic != "unknown":
        a = "The owner has not shared the required information."
    if topic == "sales" and "sales" in r:
        t = r["sales"]["trend"]
        a = (
            "Sales excluding GST from May through August were "
            + ", ".join(lakh(x["value"]) for x in t[5:9])
            + ". August recovered above May. Vouchers show the drop but cannot establish its cause. Check order records."
        )
    if topic == "collections" and "collections" in r:
        c = r["collections"]
        x = max(c["customers"], key=lambda x: x["days"])
        a = f'{lakh(c["total"])} unpaid. Call {x["name"]} first. Its oldest open bill is {x["days"]} days old. Confirm terms before calling it overdue. Source — sales and receipt references.'
    if topic == "concentration" and "sales" in r and "collections" in r:
        top = sorted(r["collections"]["customers"], key=lambda x: -x["sales"])[:3]
        a = (
            f'Top three account for {sum(x["sales"] for x in top)/r["sales"]["total"]:.2%} of sales. Oldest open bills in days — '
            + ", ".join(f'{x["name"]} ({x["days"]})' for x in top)
            + ". Source — sales and receipt vouchers."
        )
    if topic == "loan" and "loan" in r:
        l = r["loan"]
        emi = 4500000 * 0.01 / (1 - 1.01**-60)
        a = f'Existing principal {lakh(l["balance"])}. At 12% for 60 months, ₹45 lakh adds ₹{emi:,.0f}/month. Average monthly cash change after both loans would be {lakh(l["net"]-emi)}. {sum(x["value"]<emi for x in l["months"])} months would be negative. Verify reserves and bank statements. Source — cash, bank and term loan ledgers.'
    return {"answer": a, "mode": mode}
