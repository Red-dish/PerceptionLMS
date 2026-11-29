"""v3 Feature A: a course assistant that answers only from the unit documents.

1. Ingest: a lecturer marks a course file as chatbot material. We extract its text, split it
   into page-sized chunks and store them against the course. Only those approved chunks are
   ever sent to the language model.
2. Ask: we pick the chunks that share the most words with the question (no vector database;
   the unit documents are small), send them with strict instructions to our Qwen model on
   Modal, and parse its JSON answer.
3. Check: every quote the model cites must really appear in the cited document. If any
   doesn't, the answer becomes "I cannot confirm", so the bot can't invent a source.

Privacy: only the question and unit-document text leave AWS. No student records, marks or
risk data are ever put in the prompt.
"""

import io
import json
import math
import re
from collections import Counter
from datetime import UTC, datetime

import httpx
from fastapi import HTTPException, status
from pypdf import PdfReader

from app import db
from app.config import get_settings

# Whole PDF pages where possible, so a page keeps its heading (for example "Assessment Number 3").
CHUNK_CHARS = 4_000
TOP_CHUNKS = 6
CANVAS_NOTE = "Please check the current official Canvas page for this unit."
CANNOT_CONFIRM = "I cannot confirm that from the MAI600 unit documents. Please ask your lecturer or check the official Canvas page."
STOPWORDS = frozenset(
    """a an and are as at be by can do does for from how i in is it me my of on or the this to
    what when where which who why will with you your about there their they we our""".split()
)

SYSTEM_PROMPT = f"""You are the course assistant for the unit {{course}}. You answer students' questions
using ONLY the numbered excerpts from the unit documents below. Rules:
- Use only facts stated in the excerpts. Never use general knowledge. Never guess or invent dates.
- "A1", "A2", "A3" and "A4" mean Assessment 1 to 4 (written "Assessment Number 3" or "Assessment 3" in the documents).
- Every answer must cite at least one excerpt: give its document name, page, and a short quote
  copied word for word from that excerpt (at most 25 words).
- If two excerpts give different dates or details for the same thing, set "conflict" to true,
  state both versions with their sources, and tell the student: "{CANVAS_NOTE}"
- If the excerpts do not contain the answer, set "can_confirm" to false and answer exactly:
  "{CANNOT_CONFIRM}"
- Keep answers short and plain (at most 4 sentences).
Reply with ONLY a JSON object, no other text:
{{{{"answer": "...", "sources": [{{{{"document": "...", "page": 1, "quote": "..."}}}}], "conflict": false, "can_confirm": true}}}}"""


# A second, narrow pass. A small model often answers from the first matching excerpt and
# misses that another excerpt gives a different number (the MAI600 outline has two late-penalty
# rules, for example). This pass only looks for that, and its quote is checked like any other.
CONFLICT_PROMPT = """You check a course assistant's answer against unit document excerpts.
Does any excerpt give a DIFFERENT date, deadline, percentage, number or rule for the SAME thing
the answer is about? Extra detail or a different topic is NOT a conflict; only a contradiction is.
If there is a contradiction, copy word for word the sentence from the excerpt that disagrees
(at most 40 words). Reply with ONLY a JSON object, no other text:
{"conflict": true, "document": "...", "page": 1, "quote": "..."} or {"conflict": false}"""


# Ingest
def chunk_key(course_id: str, material_id: str, number: int) -> tuple[str, str]:
    return f"COURSE#{course_id}", f"CHUNK#{material_id}#{number:04d}"


def extract_pages(data: bytes, file_name: str) -> list[tuple[int, str]]:
    """The text of each page, as (page number, text). Text files count as one page."""
    if file_name.lower().endswith(".pdf"):
        reader = PdfReader(io.BytesIO(data))
        return [(number, page.extract_text() or "") for number, page in enumerate(reader.pages, start=1)]
    if file_name.lower().endswith((".txt", ".md")):
        return [(1, data.decode("utf-8", errors="replace"))]
    raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Only PDF, TXT and MD files can be used by the assistant")


def split_page(text: str) -> list[str]:
    """Split a long page into pieces of about CHUNK_CHARS, on line breaks."""
    text = re.sub(r"[ \t]+", " ", text).strip()
    pieces, current = [], ""
    for line in text.splitlines():
        if current and len(current) + len(line) > CHUNK_CHARS:
            pieces.append(current.strip())
            current = ""
        current += line + "\n"
    if current.strip():
        pieces.append(current.strip())
    return pieces


def ingest(course_id: str, material: dict, data: bytes) -> int:
    """Replace this material's chunks with freshly extracted ones. Returns the chunk count."""
    for old in db.query(f"COURSE#{course_id}", f"CHUNK#{material['id']}#"):
        db.delete((old["PK"], old["SK"]))
    number = 0
    for page, text in extract_pages(data, material["file_name"]):
        for piece in split_page(text):
            db.put(
                chunk_key(course_id, material["id"], number),
                {"material_id": material["id"], "document": material["file_name"], "page": page, "text": piece},
            )
            number += 1
    return number


def course_chunks(course_id: str) -> list[dict]:
    return [db.strip_keys(item) for item in db.query(f"COURSE#{course_id}", "CHUNK#")]


# Ask
# Words students use that the unit documents phrase differently.
RELATED = {
    "about": ("overview", "unit"),
    "due": ("date", "deadline", "week"),
    "deadline": ("due", "date"),
    "required": ("requirements", "submission", "detailed"),
    "require": ("requirements", "submission", "detailed"),
    "need": ("requirements", "submission"),
    "late": ("penalty", "submission"),
}


def stem(word: str) -> str:
    """A rough stem, so "requirements" matches "required"."""
    for suffix in ("ments", "ment", "ing", "ed", "es", "s"):
        if len(word) > len(suffix) + 3 and word.endswith(suffix):
            return word[: -len(suffix)]
    return word


def words(text: str) -> list[str]:
    return [stem(w) for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in STOPWORDS]


def question_words(question: str) -> set[str]:
    raw = re.findall(r"[a-z0-9]+", question.lower())
    related = [extra for w in raw for extra in RELATED.get(w, ())]
    return set(words(" ".join(raw + related)))


def pick_chunks(question: str, chunks: list[dict], top: int = TOP_CHUNKS) -> list[dict]:
    """The chunks that share the most (rare) words with the question."""
    asked = question_words(question)
    if not asked or not chunks:
        return []
    counts = [Counter(words(chunk["text"])) for chunk in chunks]
    df = Counter(word for count in counts for word in set(count))
    scored = []
    for chunk, count in zip(chunks, counts, strict=True):
        matched = [w for w in asked if count[w]]
        score = sum((1 + math.log(count[w])) * math.log(1 + len(chunks) / df[w]) for w in matched)
        # Prefer chunks that cover more of the question, not just one common word many times.
        score *= (len(matched) / len(asked)) ** 2
        if score > 0:
            scored.append((score, chunk))
    scored.sort(key=lambda item: -item[0])
    return [chunk for _, chunk in scored[:top]]


def build_messages(course_code: str, question: str, excerpts: list[dict]) -> list[dict]:
    """The prompt. It holds the unit excerpts and the question, and nothing about any student."""
    numbered = "\n\n".join(
        f"[{n}] Document: {c['document']}, page {c['page']}\n{c['text']}" for n, c in enumerate(excerpts, start=1)
    )
    return [
        {"role": "system", "content": SYSTEM_PROMPT.format(course=course_code)},
        {"role": "user", "content": f"Unit document excerpts:\n\n{numbered or '(none found)'}\n\nQuestion: {question}"},
    ]


def ask_llm(messages: list[dict]) -> str:
    """Send the prompt to our Qwen model on Modal and return its reply text. Tests replace this."""
    settings = get_settings()
    if not settings.modal_chat_url:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "The course assistant isn't connected yet")
    headers = {"Modal-Key": settings.modal_key or "", "Modal-Secret": settings.modal_secret or ""}
    try:
        response = httpx.post(
            settings.modal_chat_url,
            json={"messages": messages, "max_tokens": 400},
            headers=headers,
            timeout=25,
        )
        response.raise_for_status()
    except httpx.HTTPError as exc:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "The assistant is waking up. Please try again in a minute."
        ) from exc
    return response.json()["text"]


def _normalise(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", text.lower())).strip()


def parse_reply(text: str) -> dict:
    text = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL)
    match = re.search(r"\{.*\}", text, flags=re.DOTALL)
    if not match:
        return {}
    try:
        reply = json.loads(match.group(0))
    except json.JSONDecodeError:
        return {}
    return reply if isinstance(reply, dict) else {}


def verify(reply: dict, excerpts: list[dict]) -> dict:
    """Keep only sources whose quote really is in that document. No valid source, no answer."""
    sources = []
    for source in reply.get("sources") or []:
        if not isinstance(source, dict):
            continue
        quote = _normalise(str(source.get("quote", "")))
        document = str(source.get("document", ""))
        # The model sometimes writes the name as "file.pdf, page 12", so the file name only has to
        # appear in it. The quote check is what matters: the words must really be in that file.
        match = next(
            (c for c in excerpts if c["document"] in document and quote and quote in _normalise(c["text"])), None
        )
        if match:
            sources.append({"document": match["document"], "page": int(match["page"]), "quote": str(source["quote"])})
    can_confirm = bool(reply.get("can_confirm")) and bool(sources) and bool(str(reply.get("answer", "")).strip())
    if not can_confirm:
        return {"answer": CANNOT_CONFIRM, "sources": [], "conflict": False, "can_confirm": False}
    return {
        "answer": str(reply["answer"]).strip(),
        "sources": sources,
        "conflict": bool(reply.get("conflict")),
        "can_confirm": True,
    }


def count_question(user_id: str) -> None:
    """A per-user daily question limit, to cap GPU cost."""
    today = datetime.now(UTC).date().isoformat()
    result = db.table().update_item(
        Key={"PK": f"USER#{user_id}", "SK": f"CHATCOUNT#{today}"},
        UpdateExpression="ADD questions :one",
        ExpressionAttributeValues={":one": 1},
        ReturnValues="UPDATED_NEW",
    )
    if int(result["Attributes"]["questions"]) > get_settings().chat_daily_limit:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "You've reached today's question limit. Try again tomorrow.")


def numbered_excerpts(excerpts: list[dict]) -> str:
    return "\n\n".join(
        f"[{n}] Document: {c['document']}, page {c['page']}\n{c['text']}" for n, c in enumerate(excerpts, start=1)
    )


def find_conflict(question: str, result: dict, excerpts: list[dict]) -> dict | None:
    """Ask the model whether any excerpt contradicts the answer. Returns the disagreeing source,
    only if its quote is really in that excerpt, holds a number or date, and isn't already cited."""
    cited = "; ".join(f"{s['document']} p.{s['page']}: {s['quote']}" for s in result["sources"])
    check = parse_reply(ask_llm([
        {"role": "system", "content": CONFLICT_PROMPT},
        {
            "role": "user",
            "content": f"Excerpts:\n\n{numbered_excerpts(excerpts)}\n\n"
            f"Question: {question}\nAnswer: {result['answer']}\nAnswer's sources: {cited}",
        },
    ]))
    if not check.get("conflict"):
        return None
    found = verify({"answer": "x", "can_confirm": True, "sources": [check]}, excerpts)["sources"]
    if not found or not re.search(r"\d", found[0]["quote"]):
        return None
    if _normalise(found[0]["quote"]) in {_normalise(s["quote"]) for s in result["sources"]}:
        return None
    return found[0]


def answer(course: dict, question: str) -> dict:
    excerpts = pick_chunks(question, course_chunks(course["id"]))
    if not excerpts:
        return {"answer": CANNOT_CONFIRM, "sources": [], "conflict": False, "can_confirm": False}
    reply = parse_reply(ask_llm(build_messages(course["code"], question, excerpts)))
    result = verify(reply, excerpts)
    if result["can_confirm"] and not result["conflict"]:
        other = find_conflict(question, result, excerpts)
        if other:
            result["answer"] = (
                f"{result['answer']}\n\nHowever, the unit documents disagree: {other['document']} "
                f"page {other['page']} says \"{other['quote']}\". {CANVAS_NOTE}"
            )
            result["sources"].append(other)
            result["conflict"] = True
    return result
