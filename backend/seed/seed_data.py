import random
from datetime import date, timedelta
from decimal import Decimal
from sqlalchemy.orm import Session
from core.security import hash_password
from database.session import Base, SessionLocal, engine
from models.entities import (
    Crop,
    District,
    Mandi,
    Role,
    SavedAlert,
    User,
    UserRole,
    UserWatchlist,
)
from services.ingestion_service import ingest_price_record


def run_seed(db: Session) -> dict:
    # 1. Roles
    roles_spec = [
        ("farmer", "Agricultural producer selling crops at mandis"),
        ("trader", "Commercial commodity trader and market analyst"),
        ("admin", "Platform system administrator"),
    ]
    roles_by_name = {}
    for r_name, r_desc in roles_spec:
        r = db.query(Role).filter(Role.name == r_name).first()
        if not r:
            r = Role(name=r_name, description=r_desc)
            db.add(r)
            db.flush()
        roles_by_name[r_name] = r

    # 2. Districts
    districts_spec = [
        ("Hooghly", "West Bengal", "WB-HGL"),
        ("Bardhaman", "West Bengal", "WB-BDN"),
        ("Nadia", "West Bengal", "WB-NDA"),
        ("Howrah", "West Bengal", "WB-HWH"),
        ("Murshidabad", "West Bengal", "WB-MSD"),
        ("Nashik", "Maharashtra", "MH-NSK"),
    ]
    districts_by_name = {}
    for d_name, d_state, d_code in districts_spec:
        d = db.query(District).filter(District.name == d_name, District.state == d_state).first()
        if not d:
            d = District(name=d_name, state=d_state, region_code=d_code)
            db.add(d)
            db.flush()
        districts_by_name[d_name] = d

    # 3. Mandis
    mandis_spec = [
        ("Sheoraphuli Regulated Market", "SHP-01", "Hooghly", "GT Road, Sheoraphuli, Hooghly", 18.0),
        ("Tarakeswar Krishi Mandi", "TRK-02", "Hooghly", "Station Road, Tarakeswar", 34.0),
        ("Singur Wholesale Mandi", "SNG-03", "Hooghly", "Durgapur Expressway Link, Singur", 14.0),
        ("Memari Wholesale Market", "MMR-01", "Bardhaman", "NH-19 Bypass, Memari", 48.0),
        ("Kalna Krishi Bazaar", "KLN-02", "Bardhaman", "Purbasthali Road, Kalna", 55.0),
        ("Krishnanagar Central Mandi", "KRS-01", "Nadia", "NH-12 Market Yard, Krishnanagar", 68.0),
        ("Kalyani Agri Terminal", "KLY-02", "Nadia", "Industrial Growth Center, Kalyani", 42.0),
        ("Uluberia Wholesale Mandi", "ULB-01", "Howrah", "NH-16 Market Complex, Uluberia", 36.0),
        ("Berhampore Regulated Mandi", "BRH-01", "Murshidabad", "Lalbagh Link Road, Berhampore", 115.0),
        ("Lasalgaon Onion & Agri Mandi", "LSG-01", "Nashik", "APMC Yard, Lasalgaon", 145.0),
    ]
    mandis_by_code = {}
    for m_name, m_code, dist_name, addr, dist_km in mandis_spec:
        m = db.query(Mandi).filter(Mandi.code == m_code).first()
        if not m:
            m = Mandi(
                name=m_name,
                code=m_code,
                district_id=districts_by_name[dist_name].id,
                address=addr,
                default_distance_km=Decimal(str(dist_km)),
            )
            db.add(m)
            db.flush()
        mandis_by_code[m_code] = m

    # 4. Crops (10 core Indian agricultural commodities with baseline prices INR/Quintal)
    crops_spec = [
        ("Potato", "आलू", "আলু", "Vegetables", "potato", 1820.0),
        ("Rice", "चावल (धान)", "চাল (ধান)", "Cereals", "rice", 2480.0),
        ("Wheat", "गेहूं", "গম", "Cereals", "wheat", 2360.0),
        ("Onion", "प्याज", "পেঁয়াজ", "Vegetables", "onion", 2150.0),
        ("Tomato", "टमाटर", "টমেটো", "Vegetables", "tomato", 1950.0),
        ("Maize", "मक्का", "ভুট্টা", "Cereals", "maize", 2090.0),
        ("Mustard", "सरसों", "সরিষা", "Oilseeds", "mustard", 5650.0),
        ("Jute", "जूट (पटसन)", "পাট", "Cash Crops", "jute", 5120.0),
        ("Brinjal", "बैंगन", "বেগুন", "Vegetables", "brinjal", 1680.0),
        ("Cauliflower", "फूलगोभी", "ফুলকপি", "Vegetables", "cauliflower", 1740.0),
    ]
    crops_by_name = {}
    base_prices = {}
    for c_name, hi, bn, cat, icon, base_p in crops_spec:
        c = db.query(Crop).filter(Crop.name == c_name).first()
        if not c:
            c = Crop(
                name=c_name,
                local_name_hi=hi,
                local_name_bn=bn,
                category=cat,
                icon_key=icon,
                unit="Quintal",
            )
            db.add(c)
            db.flush()
        crops_by_name[c_name] = c
        base_prices[c_name] = base_p

    # 5. Demo Accounts (Argon2 hashed)
    demo_users_spec = [
        ("Rameshwar Mondal (Demo Farmer)", "farmer@xyzmandi.demo", "Demo@123", "farmer", "Hooghly", "+91-98300-11001"),
        ("Subhashree Agro Traders (Demo)", "trader@xyzmandi.demo", "Demo@123", "trader", "Bardhaman", "+91-98300-22002"),
        ("Platform Administrator (Demo)", "admin@xyzmandi.demo", "Demo@123", "admin", "Hooghly", "+91-98300-99009"),
    ]
    users_by_email = {}
    for full_name, email, raw_pw, role_name, dist_name, phone in demo_users_spec:
        u = db.query(User).filter(User.email == email).first()
        if not u:
            u = User(
                full_name=full_name,
                email=email,
                password_hash=hash_password(raw_pw),
                phone=phone,
                preferred_district_id=districts_by_name[dist_name].id,
                is_active=True,
                is_demo=True,
            )
            db.add(u)
            db.flush()
            db.add(UserRole(user_id=u.id, role_id=roles_by_name[role_name].id))
        users_by_email[email] = u

    # 6. Seed 30-day Historical Prices + Latest Snapshot (Deterministic random walk)
    rng = random.Random(20261201)
    today = date.today()
    mandi_list = list(mandis_by_code.values())

    for crop_name, crop_obj in crops_by_name.items():
        base = base_prices[crop_name]
        for m_idx, mandi_obj in enumerate(mandi_list):
            # Give each mandi a distinct regional price offset (-6% to +11%)
            mandi_factor = 0.94 + (m_idx * 0.018)
            running_modal = round(base * mandi_factor, 2)

            for day_offset in range(29, -1, -1):
                rec_date = today - timedelta(days=day_offset)
                drift = rng.uniform(-0.022, 0.025)
                running_modal = round(max(base * 0.72, min(base * 1.38, running_modal * (1 + drift))), 2)
                spread = round(running_modal * rng.uniform(0.05, 0.09), 2)
                min_p = round(running_modal - spread, 2)
                max_p = round(running_modal + spread, 2)

                ingest_price_record(
                    db=db,
                    mandi_id=mandi_obj.id,
                    crop_id=crop_obj.id,
                    min_price=min_p,
                    max_price=max_p,
                    modal_price=running_modal,
                    price_date=rec_date,
                    data_source="DEMO DATA (Simulated Agmarknet Feed)",
                    is_demo_data=True,
                )

    # 7. Seed Sample Alerts & Watchlist for Demo Users
    farmer = users_by_email["farmer@xyzmandi.demo"]
    if db.query(SavedAlert).filter(SavedAlert.user_id == farmer.id).count() == 0:
        a1 = SavedAlert(
            user_id=farmer.id,
            crop_id=crops_by_name["Potato"].id,
            district_id=districts_by_name["Hooghly"].id,
            condition_type="ABOVE",
            target_price=Decimal("1800.00"),
            is_active=True,
        )
        a2 = SavedAlert(
            user_id=farmer.id,
            crop_id=crops_by_name["Onion"].id,
            condition_type="ABOVE",
            target_price=Decimal("2250.00"),
            is_active=True,
        )
        db.add_all([a1, a2])

    trader = users_by_email["trader@xyzmandi.demo"]
    if db.query(UserWatchlist).filter(UserWatchlist.user_id == trader.id).count() == 0:
        w1 = UserWatchlist(
            user_id=trader.id,
            crop_id=crops_by_name["Potato"].id,
            mandi_id=mandis_by_code["SHP-01"].id,
            notes="Primary Hooghly procurement benchmark",
        )
        w2 = UserWatchlist(
            user_id=trader.id,
            crop_id=crops_by_name["Mustard"].id,
            mandi_id=mandis_by_code["MMR-01"].id,
            notes="High-margin oilseed arbitrage watch",
        )
        db.add_all([w1, w2])

    db.commit()
    return {
        "status": "seeded",
        "crops": len(crops_by_name),
        "districts": len(districts_by_name),
        "mandis": len(mandi_by_code),
        "demo_users": len(users_by_email),
    }


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    session = SessionLocal()
    try:
        res = run_seed(session)
        print("XYZ Mandi Database Seed Complete:", res)
    finally:
        session.close()
