from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from database import get_db
from auth import get_current_user
import models

router = APIRouter(prefix="/api", tags=["interactions"])


class InteractionCreate(BaseModel):
    summary: str
    date: Optional[str] = None


class ReminderCreate(BaseModel):
    remind_at: str
    message: str


def _get_contact(contact_id: int, user, db: Session):
    contact = db.query(models.Contact).filter(
        models.Contact.id == contact_id, models.Contact.owner_id == user.id
    ).first()
    if not contact:
        raise HTTPException(status_code=404, detail="Контакт не найден")
    return contact


@router.post("/contacts/{contact_id}/interactions")
def add_interaction(contact_id: int, data: InteractionCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    contact = _get_contact(contact_id, user, db)
    date = datetime.fromisoformat(data.date) if data.date else datetime.utcnow()
    interaction = models.Interaction(contact_id=contact.id, summary=data.summary, date=date)
    db.add(interaction)
    contact.last_contact = date
    db.commit()
    return {"id": interaction.id, "date": interaction.date.isoformat(), "summary": interaction.summary}


@router.delete("/interactions/{interaction_id}")
def delete_interaction(interaction_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    interaction = db.query(models.Interaction).join(models.Contact).filter(
        models.Interaction.id == interaction_id,
        models.Contact.owner_id == user.id,
    ).first()
    if not interaction:
        raise HTTPException(status_code=404, detail="Не найдено")
    db.delete(interaction)
    db.commit()
    return {"ok": True}


@router.post("/contacts/{contact_id}/reminders")
def add_reminder(contact_id: int, data: ReminderCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    contact = _get_contact(contact_id, user, db)
    reminder = models.Reminder(
        contact_id=contact.id,
        remind_at=datetime.fromisoformat(data.remind_at),
        message=data.message,
    )
    db.add(reminder)
    db.commit()
    return {"id": reminder.id, "remind_at": reminder.remind_at.isoformat(), "message": reminder.message}


@router.patch("/reminders/{reminder_id}/done")
def mark_reminder_done(reminder_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    reminder = db.query(models.Reminder).join(models.Contact).filter(
        models.Reminder.id == reminder_id,
        models.Contact.owner_id == user.id,
    ).first()
    if not reminder:
        raise HTTPException(status_code=404, detail="Не найдено")
    reminder.done = True
    db.commit()
    return {"ok": True}


@router.get("/reminders")
def get_all_reminders(db: Session = Depends(get_db), user=Depends(get_current_user)):
    reminders = (
        db.query(models.Reminder)
        .join(models.Contact)
        .filter(models.Contact.owner_id == user.id, models.Reminder.done == False)
        .order_by(models.Reminder.remind_at)
        .all()
    )
    return [
        {
            "id": r.id,
            "contact_id": r.contact_id,
            "contact_name": r.contact.name,
            "remind_at": r.remind_at.isoformat(),
            "message": r.message,
        }
        for r in reminders
    ]
