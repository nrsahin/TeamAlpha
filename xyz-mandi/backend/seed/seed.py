import random
from datetime import timedelta
from argon2 import PasswordHasher
from app.models import db, User, Crop, District, Mandi, Price, now

BASE = {"Rice":2300,"Wheat":2400,"Potato":1200,"Onion":1800,"Tomato":2000,"Maize":2100,"Mustard":5500,"Jute":5200,"Brinjal":2200,"Cauliflower":1900}
MANDIS = {"Kolkata":[("Koley Market",56),("Sealdah Market",58)],"Howrah":[("Howrah Mandi",48)],"Hooghly":[("Singur Mandi",44),("Arambagh Mandi",78)],
          "Purba Bardhaman":[("Bardhaman Mandi",52)],"Nadia":[("Krishnanagar Mandi",18)],"Murshidabad":[("Berhampore Mandi",68)],"Siliguri":[("Siliguri Regulated Market",190)]}
DEMO = [("Demo Farmer","farmer@xyzmandi.demo","farmer"),("Demo Trader","trader@xyzmandi.demo","trader"),("Demo Admin","admin@xyzmandi.demo","admin")]

def run():
    db.create_all()
    if Crop.query.first(): print("Already seeded; skipping."); return
    ph = PasswordHasher()
    for n, e, r in DEMO:
        db.session.add(User(name=n, email=e, role=r, is_verified=True, password_hash=ph.hash("Demo@123")))
    for c in BASE: db.session.add(Crop(name=c))
    for d, ms in MANDIS.items():
        dist = District(name=d); db.session.add(dist); db.session.flush()
        for m, km in ms: db.session.add(Mandi(name=m, district_id=dist.id, distance_km=km))
    db.session.flush()
    today = now().date(); rng = random.Random(42)
    for crop in Crop.query:
        for m in Mandi.query:
            p = BASE[crop.name] * rng.uniform(.92, 1.08)
            for i in range(29, -1, -1):
                p = max(BASE[crop.name] * .6, p * rng.uniform(.985, 1.015))
                db.session.add(Price(crop_id=crop.id, mandi_id=m.id, price_date=today - timedelta(days=i),
                    min_price=round(p*.93, 2), max_price=round(p*1.07, 2), modal_price=round(p, 2), source="DEMO DATA", is_demo=True))
    db.session.commit()
