from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional, Literal
from pydantic import BaseModel, EmailStr, Field, field_validator


# --- Auth Schemas ---
class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    remember_me: bool = False


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    role: Literal["farmer", "trader"] = "farmer"
    phone: Optional[str] = Field(None, max_length=30)
    preferred_district_id: Optional[int] = None


class RefreshTokenRequest(BaseModel):
    refresh_token: str = Field(..., min_length=16)


class UserProfileResponse(BaseModel):
    id: int
    full_name: str
    email: str
    phone: Optional[str] = None
    roles: List[str]
    primary_role: str
    preferred_district_id: Optional[int] = None
    preferred_district_name: Optional[str] = None
    preferred_language: str
    is_demo: bool
    last_login_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserProfileResponse


# --- Reference Entities ---
class DistrictOut(BaseModel):
    id: int
    name: str
    state: str
    region_code: Optional[str] = None
    mandi_count: int = 0

    class Config:
        from_attributes = True


class CropOut(BaseModel):
    id: int
    name: str
    local_name_hi: Optional[str] = None
    local_name_bn: Optional[str] = None
    category: str
    icon_key: str
    unit: str
    is_active: bool = True

    class Config:
        from_attributes = True


class MandiOut(BaseModel):
    id: int
    name: str
    code: str
    district_id: int
    district_name: str
    state: str
    address: Optional[str] = None
    default_distance_km: float
    market_fee_pct: float
    is_active: bool = True


# --- Prices & Profit Ranking ---
class MandiPriceItem(BaseModel):
    price_id: int
    mandi_id: int
    mandi_name: str
    mandi_code: str
    district_id: int
    district_name: str
    state: str
    crop_id: int
    crop_name: str
    crop_icon: str
    min_price: float
    max_price: float
    modal_price: float
    previous_modal_price: Optional[float] = None
    price_change: float
    price_change_pct: float
    price_date: date
    data_source: str
    is_demo_data: bool
    ingested_at: datetime
    default_distance_km: float
    sparkline: List[float] = []
    # Dynamic Net Profit Calculation Fields
    quantity_quintals: float
    distance_km: float
    transport_cost: float
    gross_revenue: float
    net_revenue: float
    net_profit_per_quintal: float
    profit_rank: int = 1


class PriceListResponse(BaseModel):
    items: List[MandiPriceItem]
    total: int
    page: int
    page_size: int
    assumptions: dict
    data_mode: str


class PriceTrendPoint(BaseModel):
    date: date
    min_price: float
    max_price: float
    modal_price: float


class PriceTrendResponse(BaseModel):
    crop_id: int
    crop_name: str
    mandi_id: Optional[int] = None
    mandi_name: str
    days: int
    points: List[PriceTrendPoint]
    data_source: str
    is_demo_data: bool


class CompareItemInput(BaseModel):
    mandi_id: int
    distance_km: Optional[float] = Field(None, ge=0, le=5000)
    custom_transport_cost: Optional[float] = Field(None, ge=0)


class CompareRequestQuery(BaseModel):
    crop_id: int
    quantity: float = Field(50.0, gt=0, le=100000)
    cost_per_km: float = Field(18.0, ge=0, le=5000)


# --- Alerts & Watchlist ---
class AlertCreate(BaseModel):
    crop_id: int
    district_id: Optional[int] = None
    mandi_id: Optional[int] = None
    condition_type: Literal["ABOVE", "BELOW"] = "ABOVE"
    target_price: float = Field(..., gt=0, le=1000000)


class AlertUpdate(BaseModel):
    district_id: Optional[int] = None
    mandi_id: Optional[int] = None
    condition_type: Optional[Literal["ABOVE", "BELOW"]] = None
    target_price: Optional[float] = Field(None, gt=0, le=1000000)
    is_active: Optional[bool] = None


class AlertOut(BaseModel):
    id: int
    crop_id: int
    crop_name: str
    crop_icon: str
    district_id: Optional[int] = None
    district_name: Optional[str] = None
    mandi_id: Optional[int] = None
    mandi_name: Optional[str] = None
    condition_type: str
    target_price: float
    is_active: bool
    last_triggered_at: Optional[datetime] = None
    created_at: datetime


class AlertHistoryOut(BaseModel):
    id: int
    alert_id: int
    crop_name: Optional[str] = None
    mandi_name: Optional[str] = None
    triggered_price: float
    message: str
    is_read: bool
    triggered_at: datetime


class WatchlistCreate(BaseModel):
    crop_id: int
    mandi_id: Optional[int] = None
    notes: Optional[str] = Field(None, max_length=255)


class WatchlistOut(BaseModel):
    id: int
    crop_id: int
    crop_name: str
    crop_icon: str
    mandi_id: Optional[int] = None
    mandi_name: Optional[str] = None
    district_name: Optional[str] = None
    latest_modal_price: Optional[float] = None
    price_change_pct: Optional[float] = None
    notes: Optional[str] = None
    created_at: datetime


# --- Admin Schemas ---
class AdminCropCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    local_name_hi: Optional[str] = None
    local_name_bn: Optional[str] = None
    category: str = Field("Vegetables", max_length=60)
    icon_key: str = Field("sprout", max_length=50)
    unit: str = Field("Quintal", max_length=20)


class AdminMandiCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    code: str = Field(..., min_length=2, max_length=40)
    district_id: int
    address: Optional[str] = None
    default_distance_km: float = Field(25.0, ge=0, le=2000)


class AdminPriceUpsert(BaseModel):
    mandi_id: int
    crop_id: int
    min_price: float = Field(..., gt=0)
    max_price: float = Field(..., gt=0)
    modal_price: float = Field(..., gt=0)
    price_date: date
    data_source: str = Field("ADMIN_MANUAL_ENTRY", max_length=80)
    is_demo_data: bool = True

    @field_validator("max_price")
    @classmethod
    def check_max_ge_min(cls, v, info):
        if "min_price" in info.data and v < info.data["min_price"]:
            raise ValueError("max_price must be greater than or equal to min_price")
        return v
