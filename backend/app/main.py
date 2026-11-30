from fastapi import FastAPI

from app.api.routers import auth

app = FastAPI(title="TRAVIS Banking Assistant API")
app.include_router(auth.router)


@app.get("/health")
def health():
    return {"status": "ok", "service": "travis-api"}