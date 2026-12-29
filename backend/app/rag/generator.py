import json
import re
import sys

import httpx

from app.core.config import settings
from app.rag.retriever import RetrieverNotReady, search

TOP_K = 5
MIN_TOP_SCORE = 0.40  # if even the best chunk scores below this, we do not answer
MIN_SCORE = 0.30   # chunks scoring below this are ignored
OLLAMA_TIMEOUT_SECONDS = 180

NO_EVIDENCE_TEXT = "The available documents do not contain enough information to answer this question."
DEFAULT_GUIDANCE = "Please contact your bank's official customer care for help with this."


class LLMError(Exception):
    pass


# Property order matters: the model writes the answer first and decides the flag last.
SCHEMA = {
    "type": "object",
    "properties": {
        "answer": {"type": "string"},
        "used_sources": {"type": "array", "items": {"type": "integer"}},
        "insufficient_evidence": {"type": "boolean"},
        "general_guidance": {"type": "string"},
    },
    "required": ["answer", "used_sources", "insufficient_evidence", "general_guidance"],
}

SYSTEM_PROMPT = """You are TRAVIS, a banking support assistant in an educational prototype. You help customers and support agents.

You receive numbered evidence passages and a question. Work in this order:
1. Write the answer using the passages. Give clear steps when the passages list steps.
2. List in used_sources the numbers of the passages you used. Never invent a number.
3. Set insufficient_evidence to true ONLY if none of the passages helps answer the question. If any passage helps, set it to false.

Rules:
- Use ONLY the passages. Do not add facts from outside knowledge to the answer.
- Every step, number, name and fact in the answer must appear in the passages. Do not add steps, buttons, menus or links that the passages do not mention.
- A passage that only mentions a related word or topic does not answer the question. The passage must actually state the answer.
- If the passages answer only part of the question, answer that part and say clearly what the documents do not cover.
- Keep numbers, time limits, conditions and exceptions exactly as written.
- If passages conflict, say so in the answer.
- If insufficient_evidence is true: write one short sentence in answer saying the documents do not cover this, leave used_sources empty, and put at most 2 sentences of safe general advice in general_guidance. That advice must not be specific to any bank and must not contain phone numbers, fees, limits or time frames.
- If insufficient_evidence is false, general_guidance must be an empty string.
- Never give advice specific to a person's account. Never claim you performed an action such as blocking a card or moving money. Tell the person which steps they can take.
- Never ask for or repeat PINs, OTPs, CVV numbers, passwords or full card numbers.

TRAVIS Demo Bank is a fictional bank used in this prototype. RBI documents describe national rules. Write in short, simple sentences.

Example of the output format:
{"answer": "To block your card, open the app and ...", "used_sources": [1, 3], "insufficient_evidence": false, "general_guidance": ""}"""


def _call_ollama(question: str, chunks: list[dict]) -> dict:
    if not settings.ollama_model:
        raise LLMError("OLLAMA_MODEL is not set in backend/.env.")

    evidence = "\n\n".join(
        f"[{i}] {c['title']} (page {c['page_number']})\n{c['text']}"
        for i, c in enumerate(chunks, start=1)
    )
    payload = {
        "model": settings.ollama_model,
        "stream": False,
        "format": SCHEMA,
        "options": {"temperature": 0, "num_ctx": 4096},
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": f"EVIDENCE:\n{evidence}\n\nQUESTION: {question}"},
        ],
    }
    try:
        response = httpx.post(
            f"{settings.ollama_base_url}/api/chat", json=payload, timeout=OLLAMA_TIMEOUT_SECONDS
        )
        response.raise_for_status()
        return json.loads(response.json()["message"]["content"])
    except httpx.ConnectError:
        raise LLMError("Cannot reach Ollama. Make sure Ollama is running.") from None
    except httpx.TimeoutException:
        raise LLMError("The AI model took too long to respond. Please try again.") from None
    except httpx.HTTPStatusError as err:
        raise LLMError(
            f"Ollama returned an error ({err.response.status_code}). "
            "Check that OLLAMA_MODEL in .env matches the name shown by 'ollama list'."
        ) from None
    except (KeyError, ValueError):
        raise LLMError("The AI model returned an unreadable answer. Please try again.") from None


def _source(chunk: dict) -> dict:
    return {
        "document_id": chunk["document_id"],
        "title": chunk["title"],
        "filename": chunk["filename"],
        "publisher": chunk["publisher"],
        "source_url": chunk["source_url"],
        "effective_date": chunk["effective_date"],
        "page_number": chunk["page_number"],
        "chunk_id": chunk["chunk_id"],
        "score": round(chunk["score"], 3),
        "excerpt": chunk["text"],
    }


def _no_evidence(guidance: str = "") -> dict:
    guidance = guidance.strip()
    # Generic advice must not contain numbers (phone numbers, fees, limits, time frames).
    if not guidance or any(ch.isdigit() for ch in guidance):
        guidance = DEFAULT_GUIDANCE
    return {
        "answer": NO_EVIDENCE_TEXT,
        "insufficient_evidence": True,
        "general_guidance": guidance,
        "sources": [],
    }


def ask(question: str, debug: bool = False) -> dict:
    question = question.strip()
    found = search(question, k=TOP_K)
    chunks = [c for c in found if c["score"] >= MIN_SCORE]
    too_weak = not found or found[0]["score"] < MIN_TOP_SCORE

    if debug:
        print("--- DEBUG: retrieved chunks ---")
        for i, c in enumerate(found, start=1):
            keep = "kept" if c["score"] >= MIN_SCORE else "dropped"
            print(f"[{i}] {c['score']:.3f} {keep} | {c['filename']} p{c['page_number']}")
        if too_weak:
            print(f"Best score is below {MIN_TOP_SCORE}, so no answer will be attempted.")

    if too_weak or not chunks:
        return _no_evidence()

    data = _call_ollama(question, chunks)
    if debug:
        print("--- DEBUG: raw model reply ---")
        print(json.dumps(data, ensure_ascii=False, indent=2))
        print("------------------------------\n")

        answer = str(data.get("answer", "")).strip()
    # Small models sometimes paste the other output fields into the answer text. Cut them off.
    answer = re.split(
        r"\n\s*(?:used[_ ]sources|insufficient[_ ]evidence|general[_ ]guidance)\s*:",
        answer,
        flags=re.IGNORECASE,
    )[0].strip()    

    used = []
    for n in data.get("used_sources", []):
        if isinstance(n, int) and 1 <= n <= len(chunks) and n not in used:
            used.append(n)

    if data.get("insufficient_evidence") or not answer or not used:
        return _no_evidence(str(data.get("general_guidance", "")))

    sources, seen = [], set()
    for n in used:
        chunk = chunks[n - 1]
        key = (chunk["filename"], chunk["page_number"])
        if key not in seen:
            seen.add(key)
            sources.append(_source(chunk))

    return {
        "answer": answer,
        "insufficient_evidence": False,
        "general_guidance": "",
        "sources": sources,
    }


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    args = [a for a in sys.argv[1:] if a != "--debug"]
    debug = "--debug" in sys.argv[1:]
    question = " ".join(args) or "I lost my card, what should I do?"
    print(f"Question: {question}")
    print("Asking the AI model. This can take up to a minute...\n")
    try:
        result = ask(question, debug=debug)
    except (RetrieverNotReady, LLMError) as err:
        print(f"Error: {err}")
        sys.exit(1)
    print(f"Answer: {result['answer']}\n")
    print(f"Insufficient evidence: {result['insufficient_evidence']}")
    if result["general_guidance"]:
        print(f"General guidance: {result['general_guidance']}")
    for s in result["sources"]:
        print(f"Source: {s['title']} | page {s['page_number']} | score {s['score']}")