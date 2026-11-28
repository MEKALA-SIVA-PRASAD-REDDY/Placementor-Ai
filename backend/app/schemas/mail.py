from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator


class MailSendRequest(BaseModel):
    mode: Literal["custom", "drive_announcement"]
    subject: str | None = Field(default=None, min_length=1, max_length=200)
    message: str | None = Field(default=None, min_length=1, max_length=10000)
    drive_id: int | None = Field(default=None, gt=0)
    student_ids: list[int] | None = Field(default=None, min_length=1)

    @field_validator("subject", "message")
    @classmethod
    def reject_blank_content(cls, value: str | None) -> str | None:
        if value is not None and not value.strip():
            raise ValueError("Content cannot be blank")
        return value.strip() if value is not None else None

    @model_validator(mode="after")
    def validate_mode_fields(self):
        if self.mode == "custom" and (not self.subject or not self.message):
            raise ValueError("Custom emails require a subject and message")
        if self.mode == "drive_announcement" and self.drive_id is None:
            raise ValueError("Drive announcements require a drive")
        if self.student_ids is not None and len(set(self.student_ids)) != len(self.student_ids):
            raise ValueError("Student IDs must be unique")
        return self
