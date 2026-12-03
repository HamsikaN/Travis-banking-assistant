import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.models import Agent, Conversation, Customer, Message, User
from app.db.session import get_db
from typing import Literal

router = APIRouter(prefix="/conversations", tags=["conversations"])


class ConversationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    customer_id: uuid.UUID
    assigned_agent_id: uuid.UUID | None
    status: str
    created_at: datetime
    updated_at: datetime
    customer_name: str | None = None


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    conversation_id: uuid.UUID
    sender_type: str
    content: str
    message_type: str
    created_at: datetime


class MessageIn(BaseModel):
    content: str = Field(min_length=1, max_length=4000)


def _profile_id(db: Session, user: User):
    """Return the customer or agent profile id for this user."""
    if user.role == "customer":
        return db.scalar(select(Customer.id).where(Customer.user_id == user.id))
    if user.role == "agent":
        return db.scalar(select(Agent.id).where(Agent.user_id == user.id))
    return None


def get_accessible_conversation(db: Session, user: User, conversation_id: uuid.UUID) -> Conversation:
    """The single authorization rule used by every conversation endpoint."""
    not_found = HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")
    conversation = db.get(Conversation, conversation_id)
    if conversation is None:
        raise not_found

    profile_id = _profile_id(db, user)
    if profile_id is None:
        raise not_found
    if user.role == "customer" and conversation.customer_id != profile_id:
        raise not_found
    if user.role == "agent" and conversation.assigned_agent_id != profile_id:
        raise not_found
    return conversation


@router.get("", response_model=list[ConversationOut])
def list_conversations(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    profile_id = _profile_id(db, current_user)
    if profile_id is None:
        return []
    query = (
        select(Conversation, Customer.display_name)
        .join(Customer, Customer.id == Conversation.customer_id)
        .order_by(Conversation.updated_at.desc())
    )
    if current_user.role == "customer":
        query = query.where(Conversation.customer_id == profile_id)
    else:
        query = query.where(Conversation.assigned_agent_id == profile_id)
    return [
        ConversationOut.model_validate(conv).model_copy(update={"customer_name": name})
        for conv, name in db.execute(query).all()
    ]

@router.get("/{conversation_id}", response_model=ConversationOut)
def get_conversation(
    conversation_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_accessible_conversation(db, current_user, conversation_id)


@router.get("/{conversation_id}/messages", response_model=list[MessageOut])
def list_messages(
    conversation_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conversation = get_accessible_conversation(db, current_user, conversation_id)
    query = (
        select(Message)
        .where(Message.conversation_id == conversation.id)
        .order_by(Message.created_at)
    )
    return db.scalars(query).all()


@router.post("/{conversation_id}/messages", response_model=MessageOut, status_code=201)
def create_message(
    conversation_id: uuid.UUID,
    body: MessageIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conversation = get_accessible_conversation(db, current_user, conversation_id)
    message = Message(
        conversation_id=conversation.id,
        sender_user_id=current_user.id,
        sender_type=current_user.role,
        content=body.content.strip(),
        message_type="text",
    )
    conversation.updated_at = datetime.now(timezone.utc)
    db.add(message)
    db.commit()
    db.refresh(message)
    return message
class StatusIn(BaseModel):
    status: Literal["open", "resolved"]


@router.patch("/{conversation_id}/status", response_model=ConversationOut)
def update_status(
    conversation_id: uuid.UUID,
    body: StatusIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "agent":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only agents can change status")
    conversation = get_accessible_conversation(db, current_user, conversation_id)
    conversation.status = body.status
    conversation.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(conversation)
    return conversation