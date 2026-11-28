from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.core.database import create_tables
from app.api.routes import auth, students, companies, drives, notifications, reports, mail
from app.api.routes import resume, interview, gd, aptitude, readiness

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.API_VERSION,
    description="AI-Powered Placement Management & Career Readiness Platform",
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in settings.CORS_ORIGINS.split(",")
        if origin.strip()
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(auth.router, prefix="/api")
app.include_router(students.router, prefix="/api")
app.include_router(companies.router, prefix="/api")
app.include_router(drives.router, prefix="/api")
app.include_router(notifications.router, prefix="/api")
app.include_router(reports.router, prefix="/api")
app.include_router(resume.router, prefix="/api")
app.include_router(interview.router, prefix="/api")
app.include_router(gd.router, prefix="/api")
app.include_router(aptitude.router, prefix="/api")
app.include_router(readiness.router, prefix="/api")
app.include_router(mail.router, prefix="/api")


@app.on_event("startup")
def on_startup():
    # Import all models to register them
    import app.models  # noqa
    create_tables()


@app.get("/")
def root():
    return {
        "name": settings.PROJECT_NAME,
        "version": settings.API_VERSION,
        "docs": "/docs",
    }


@app.get("/api/health")
def health():
    return {"status": "ok"}
