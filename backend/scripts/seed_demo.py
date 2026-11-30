from sqlalchemy import select

from app.core.security import hash_password
from app.db.models import Agent, Conversation, Customer, User
from app.db.session import SessionLocal

DEMO_PASSWORD = "Demo@12345"  # demo data only, never a real password


def get_or_create_user(db, email, role):
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        user = User(email=email, password_hash=hash_password(DEMO_PASSWORD), role=role)
        db.add(user)
        db.flush()
    return user


def main():
    db = SessionLocal()
    try:
        for n in (1, 2):
            user = get_or_create_user(db, f"customer{n}@demo.test", "customer")
            customer = db.scalar(select(Customer).where(Customer.user_id == user.id))
            if customer is None:
                customer = Customer(
                    user_id=user.id,
                    display_name=f"Demo Customer {n}",
                    demo_customer_code=f"CUST-00{n}",
                )
                db.add(customer)
                db.flush()
            if db.scalar(select(Conversation).where(Conversation.customer_id == customer.id)) is None:
                db.add(Conversation(customer_id=customer.id, status="open"))

        agent_user = get_or_create_user(db, "agent1@demo.test", "agent")
        if db.scalar(select(Agent).where(Agent.user_id == agent_user.id)) is None:
            db.add(Agent(user_id=agent_user.id, display_name="Demo Agent 1", agent_code="AGT-001"))
        db.flush()
        agent = db.scalar(select(Agent).where(Agent.user_id == agent_user.id))
        cust1 = db.scalar(select(Customer).where(Customer.demo_customer_code == "CUST-001"))
        conv1 = db.scalar(select(Conversation).where(Conversation.customer_id == cust1.id))
        conv1.assigned_agent_id = agent.id
        db.commit()
        print("Demo data ready.")
    finally:
        db.close()


if __name__ == "__main__":
    main()