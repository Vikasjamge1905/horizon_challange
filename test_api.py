import os, tempfile, unittest
from uuid import uuid4
from fastapi.testclient import TestClient

folder = tempfile.TemporaryDirectory()
os.environ["DATABASE_URL"] = "sqlite:///" + folder.name + "/check.db"
os.environ["GEMINI_API_KEY"] = ""
from api.index import app


class Demo(unittest.TestCase):
    def test_flow(self):
        client = TestClient(app)
        base = "/api/" + str(uuid4()) + "/"
        owner = client.get(base + "owner").json()
        self.assertEqual(owner["sales"]["total"], 65578062.50)
        self.assertEqual(owner["loan"]["balance"], 1480000)
        self.assertEqual(owner["collections"]["total"], 10577473.39)
        self.assertEqual(owner["collections"]["over90"], 734755.32)
        self.assertNotIn("loan", client.get(base + "lender").json())
        client.put(base + "consent", json={"sales": True, "collections": True})
        r = client.get(base + "lender")
        self.assertNotIn("Ashoka", r.text)
        self.assertNotIn("SGP/", r.text)
        answer = client.post(
            base + "lender/chat", json={"question": "Top buyers?"}
        ).text
        self.assertIn("47.92%", answer)
        self.assertNotIn("Ashoka", answer)
        client.put(
            base + "decision",
            json={"status": "Request information", "note": "Bank statements"},
        )
        self.assertIn("Bank statements", client.get(base + "owner").text)
        client.put(base + "consent", json={})
        self.assertNotIn(
            "47.92%",
            client.post(base + "lender/chat", json={"question": "Top buyers?"}).text,
        )
