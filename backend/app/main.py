from fastapi import FastAPI

app = FastAPI(title="TRAVIS Banking Assistant API")

@app.get("/health")
def health():
    return {"status": "ok", "service": "travis-api"}