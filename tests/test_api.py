import os
import sys
import pytest
from fastapi.testclient import TestClient

os.environ["DATABASE_URL"] = "sqlite:///./test_xyz_mandi.db"
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../backend")))

from main import app
from database.session import Base, SessionLocal, engine
from seed.seed_data import run_seed
from services.profit_engine import calculate_net_profit


@pytest.fixture(scope="module", autouse=True)
def setup_test_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        run_seed(db)
    finally:
        db.close()
    yield
    Base.metadata.drop_all(bind=engine)
    if os.path.exists("test_xyz_mandi.db"):
        os.remove("test_xyz_mandi.db")


client = TestClient(app)


def test_profit_engine_spec_example():
    # Spec example: 50 quintals Potato
    m_a = calculate_net_profit(modal_price=1800, quantity_quintals=50, distance_km=100, explicit_transport_cost=2000)
    m_b = calculate_net_profit(modal_price=1900, quantity_quintals=50, distance_km=350, explicit_transport_cost=7000)
    m_c = calculate_net_profit(modal_price=1750, quantity_quintals=50, distance_km=50, explicit_transport_cost=1000)

    assert m_a["gross_revenue"] == 90000.0
    assert m_a["net_revenue"] == 88000.0
    assert m_b["gross_revenue"] == 95000.0
    assert m_b["net_revenue"] == 88000.0
    assert m_c["net_revenue"] == 86500.0


def test_demo_logins_and_rbac():
    # Reject invalid password
    bad = client.post("/api/auth/login", json={"email": "farmer@xyzmandi.demo", "password": "WrongPassword"})
    assert bad.status_code == 401

    # Farmer login
    farmer_res = client.post("/api/auth/login", json={"email": "farmer@xyzmandi.demo", "password": "Demo@123"})
    assert farmer_res.status_code == 200
    farmer_token = farmer_res.json()["access_token"]

    # Farmer blocked from admin endpoints
    forbidden = client.get("/api/admin/overview", headers={"Authorization": f"Bearer {farmer_token}"})
    assert forbidden.status_code == 403

    # Admin login
    admin_res = client.post("/api/auth/login", json={"email": "admin@xyzmandi.demo", "password": "Demo@123"})
    assert admin_res.status_code == 200
    admin_token = admin_res.json()["access_token"]

    admin_ok = client.get("/api/admin/overview", headers={"Authorization": f"Bearer {admin_token}"})
    assert admin_ok.status_code == 200
    assert admin_ok.json()["metrics"]["total_crops"] >= 10


def test_prices_trends_and_alerts_flow():
    login = client.post("/api/auth/login", json={"email": "trader@xyzmandi.demo", "password": "Demo@123"})
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    crops = client.get("/api/crops").json()
    potato_id = next(c["id"] for c in crops if c["name"] == "Potato")

    prices = client.get(f"/api/prices?crop_id={potato_id}&quantity=50&cost_per_km=20")
    assert prices.status_code == 200
    data = prices.json()
    assert len(data["items"]) > 0
    assert data["items"][0]["profit_rank"] == 1

    trends = client.get(f"/api/prices/trends?crop_id={potato_id}&days=30")
    assert trends.status_code == 200
    assert len(trends.json()["points"]) >= 25

    # Create alert
    created = client.post(
        "/api/alerts",
        json={"crop_id": potato_id, "condition_type": "ABOVE", "target_price": 1500.0},
        headers=headers,
    )
    assert created.status_code == 201
    alert_id = created.json()["id"]

    # Delete alert
    deleted = client.delete(f"/api/alerts/{alert_id}", headers=headers)
    assert deleted.status_code == 204
