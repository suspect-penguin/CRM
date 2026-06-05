from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from database import get_db
from auth import get_current_user
import models

router = APIRouter(prefix="/api/contacts", tags=["contacts"])


class ContactCreate(BaseModel):
    name: str
    phone: Optional[str] = None
    email: Optional[str] = None
    telegram: Optional[str] = None
    company: Optional[str] = None
    notes: Optional[str] = None


class ContactUpdate(ContactCreate):
    pass


def contact_to_dict(c: models.Contact) -> dict:
    days_since = None
    if c.last_contact:
        days_since = (datetime.utcnow() - c.last_contact).days
    return {
        "id": c.id,
        "name": c.name,
        "phone": c.phone,
        "email": c.email,
        "telegram": c.telegram,
        "company": c.company,
        "notes": c.notes,
        "last_contact": c.last_contact.isoformat() if c.last_contact else None,
        "days_since_contact": days_since,
        "created_at": c.created_at.isoformat(),
        "interactions_count": len(c.interactions),
    }


@router.get("/")
def list_contacts(db: Session = Depends(get_db), user=Depends(get_current_user)):
    contacts = db.query(models.Contact).filter(models.Contact.owner_id == user.id).all()
    return [contact_to_dict(c) for c in contacts]


@router.post("/")
def create_contact(data: ContactCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    contact = models.Contact(**data.model_dump(), owner_id=user.id)
    db.add(contact)
    db.commit()
    db.refresh(contact)
    return contact_to_dict(contact)


@router.get("/{contact_id}")
def get_contact(contact_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    contact = db.query(models.Contact).filter(
        models.Contact.id == contact_id, models.Contact.owner_id == user.id
    ).first()
    if not contact:
        raise HTTPException(status_code=404, detail="Контакт не найден")
    result = contact_to_dict(contact)
    result["interactions"] = [
        {"id": i.id, "date": i.date.isoformat(), "summary": i.summary}
        for i in sorted(contact.interactions, key=lambda x: x.date, reverse=True)
    ]
    result["reminders"] = [
        {"id": r.id, "remind_at": r.remind_at.isoformat(), "message": r.message, "done": r.done}
        for r in contact.reminders if not r.done
    ]
    return result


@router.put("/{contact_id}")
def update_contact(contact_id: int, data: ContactUpdate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    contact = db.query(models.Contact).filter(
        models.Contact.id == contact_id, models.Contact.owner_id == user.id
    ).first()
    if not contact:
        raise HTTPException(status_code=404, detail="Контакт не найден")
    for k, v in data.model_dump().items():
        setattr(contact, k, v)
    db.commit()
    db.refresh(contact)
    return contact_to_dict(contact)


@router.delete("/{contact_id}")
def delete_contact(contact_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    contact = db.query(models.Contact).filter(
        models.Contact.id == contact_id, models.Contact.owner_id == user.id
    ).first()
    if not contact:
        raise HTTPException(status_code=404, detail="Контакт не найден")
    db.delete(contact)
    db.commit()
    return {"ok": True}
