from sqlalchemy import Column, Integer, String, ForeignKey, DateTime, func
from app.core.database import Base


class Announcement(Base):
    __tablename__ = "announcements"

    id = Column(Integer, primary_key=True, index=True)
    drive_id = Column(Integer, ForeignKey("drives.id"), nullable=True)
    title = Column(String(300), nullable=False)
    message = Column(String(5000), nullable=False)
    target_group = Column(String(100), nullable=True)  # "all", branch name, etc.
    created_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime, server_default=func.now())
