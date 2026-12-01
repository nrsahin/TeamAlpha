from datetime import datetime, timezone
from flask_sqlalchemy import SQLAlchemy
db = SQLAlchemy()
def now(): return datetime.now(timezone.utc).replace(tzinfo=None)

class User(db.Model):
    __tablename__ = "users"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(255), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="farmer")
    is_verified = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=now)
    def to_dict(self): return {"id": self.id, "name": self.name, "email": self.email, "role": self.role}

class Otp(db.Model):
    __tablename__ = "email_otps"
    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(255), index=True, nullable=False)
    code_hash = db.Column(db.String(64), nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False)
    attempts = db.Column(db.Integer, default=0, nullable=False)
    created_at = db.Column(db.DateTime, default=now)

class Crop(db.Model):
    __tablename__ = "crops"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(60), unique=True, nullable=False)

class District(db.Model):
    __tablename__ = "districts"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(80), unique=True, nullable=False)

class Mandi(db.Model):
    __tablename__ = "mandis"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    district_id = db.Column(db.Integer, db.ForeignKey("districts.id"), nullable=False, index=True)
    district = db.relationship("District")
    distance_km = db.Column(db.Numeric(6, 1), nullable=False, default=0)

class Price(db.Model):
    __tablename__ = "crop_prices"
    id = db.Column(db.Integer, primary_key=True)
    crop_id = db.Column(db.Integer, db.ForeignKey("crops.id"), nullable=False)
    mandi_id = db.Column(db.Integer, db.ForeignKey("mandis.id"), nullable=False)
    price_date = db.Column(db.Date, nullable=False)
    min_price = db.Column(db.Numeric(10, 2), nullable=False)
    max_price = db.Column(db.Numeric(10, 2), nullable=False)
    modal_price = db.Column(db.Numeric(10, 2), nullable=False)
    source = db.Column(db.String(80), default="DEMO DATA")
    is_demo = db.Column(db.Boolean, default=True, nullable=False)
    updated_at = db.Column(db.DateTime, default=now)
    __table_args__ = (db.UniqueConstraint("crop_id", "mandi_id", "price_date"),
                      db.Index("ix_price_lookup", "crop_id", "mandi_id", "price_date"))

class Alert(db.Model):
    __tablename__ = "saved_alerts"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    crop_id = db.Column(db.Integer, db.ForeignKey("crops.id"), nullable=False)
    mandi_id = db.Column(db.Integer, db.ForeignKey("mandis.id"))
    target_price = db.Column(db.Numeric(10, 2), nullable=False)
    condition = db.Column(db.String(5), nullable=False)  # above | below
    active = db.Column(db.Boolean, default=True)
    created_at = db.Column(db.DateTime, default=now)
    def to_dict(self): return {"id": self.id, "crop_id": self.crop_id, "mandi_id": self.mandi_id,
        "target_price": float(self.target_price), "condition": self.condition, "active": self.active}
