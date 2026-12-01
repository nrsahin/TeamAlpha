from datetime import date, timedelta
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload
from api.deps import get_current_user
from core.config import settings
from database.session import get_db
from models.entities import (
    AlertHistory,
    Crop,
    CropPrice,
    District,
    Mandi,
    PriceHistory,
    SavedAlert,
    User,
    UserWatchlist,
)
from schemas.schemas import (
    CropOut,
    DistrictOut,
    MandiOut,
    MandiPriceItem,
    PriceListResponse,
    PriceTrendPoint,
    PriceTrendResponse,
)
from services.profit_engine import calculate_net_profit

router = APIRouter(tags=["Market Data & Analytics"])


def _get_sparkline_map(db: Session, crop_id: int | None, mandi_ids: list[int]) -> dict[tuple[int, int], list[float]]:
    if not mandi_ids:
        return {}
    cutoff = date.today() - timedelta(days=10)
    q = db.query(PriceHistory).filter(
        PriceHistory.mandi_id.in_(mandi_ids),
        PriceHistory.recorded_date >= cutoff,
    )
    if crop_id:
        q = q.filter(PriceHistory.crop_id == crop_id)
    rows = q.order_by(PriceHistory.recorded_date.asc()).all()
    mapping: dict[tuple[int, int], list[float]] = {}
    for r in rows:
        mapping.setdefault((r.mandi_id, r.crop_id), []).append(float(r.modal_price))
    return mapping


@router.get("/crops", response_model=List[CropOut])
def list_crops(search: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(Crop).filter(Crop.is_active.is_(True))
    if search:
        q = q.filter(Crop.name.ilike(f"%{search.strip()}%"))
    return q.order_by(Crop.id.asc()).all()


@router.get("/crops/{crop_id}", response_model=CropOut)
def get_crop(crop_id: int, db: Session = Depends(get_db)):
    crop = db.query(Crop).filter(Crop.id == crop_id).first()
    if not crop:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Crop not found.")
    return crop


@router.get("/districts", response_model=List[DistrictOut])
def list_districts(search: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(District).filter(District.is_active.is_(True))
    if search:
        q = q.filter(District.name.ilike(f"%{search.strip()}%"))
    districts = q.order_by(District.name.asc()).all()
    counts = dict(
        db.query(Mandi.district_id, func.count(Mandi.id))
        .filter(Mandi.is_active.is_(True))
        .group_by(Mandi.district_id)
        .all()
    )
    return [
        DistrictOut(
            id=d.id,
            name=d.name,
            state=d.state,
            region_code=d.region_code,
            mandi_count=counts.get(d.id, 0),
        )
        for d in districts
    ]


@router.get("/mandis", response_model=List[MandiOut])
def list_mandis(
    district_id: Optional[int] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db),
):
    q = db.query(Mandi).options(joinedload(Mandi.district)).filter(Mandi.is_active.is_(True))
    if district_id:
        q = q.filter(Mandi.district_id == district_id)
    if search:
        q = q.filter(Mandi.name.ilike(f"%{search.strip()}%"))
    mandis = q.order_by(Mandi.name.asc()).all()
    return [
        MandiOut(
            id=m.id,
            name=m.name,
            code=m.code,
            district_id=m.district_id,
            district_name=m.district.name,
            state=m.district.state,
            address=m.address,
            default_distance_km=float(m.default_distance_km),
            market_fee_pct=float(m.market_fee_pct),
            is_active=m.is_active,
        )
        for m in mandis
    ]


@router.get("/mandis/{mandi_id}", response_model=MandiOut)
def get_mandi(mandi_id: int, db: Session = Depends(get_db)):
    m = db.query(Mandi).options(joinedload(Mandi.district)).filter(Mandi.id == mandi_id).first()
    if not m:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mandi not found.")
    return MandiOut(
        id=m.id,
        name=m.name,
        code=m.code,
        district_id=m.district_id,
        district_name=m.district.name,
        state=m.district.state,
        address=m.address,
        default_distance_km=float(m.default_distance_km),
        market_fee_pct=float(m.market_fee_pct),
        is_active=m.is_active,
    )


@router.get("/prices", response_model=PriceListResponse)
def get_prices(
    crop_id: Optional[int] = None,
    district_id: Optional[int] = None,
    mandi_id: Optional[int] = None,
    search: Optional[str] = None,
    quantity: float = Query(50.0, gt=0, le=100000),
    cost_per_km: float = Query(18.0, ge=0, le=5000),
    custom_distance_km: Optional[float] = Query(None, ge=0, le=5000),
    custom_transport_cost: Optional[float] = Query(None, ge=0),
    sort_by: str = Query("net_revenue"),
    sort_dir: str = Query("desc"),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=200),
    db: Session = Depends(get_db),
):
    q = (
        db.query(CropPrice)
        .join(Mandi, CropPrice.mandi_id == Mandi.id)
        .join(District, Mandi.district_id == District.id)
        .join(Crop, CropPrice.crop_id == Crop.id)
        .options(joinedload(CropPrice.mandi).joinedload(Mandi.district), joinedload(CropPrice.crop))
    )

    if crop_id:
        q = q.filter(CropPrice.crop_id == crop_id)
    if district_id:
        q = q.filter(Mandi.district_id == district_id)
    if mandi_id:
        q = q.filter(CropPrice.mandi_id == mandi_id)
    if search:
        term = f"%{search.strip()}%"
        q = q.filter((Mandi.name.ilike(term)) | (District.name.ilike(term)) | (Crop.name.ilike(term)))

    records = q.all()
    mandi_ids = list({r.mandi_id for r in records})
    spark_map = _get_sparkline_map(db, crop_id, mandi_ids)

    enriched: List[MandiPriceItem] = []
    for r in records:
        dist = custom_distance_km if custom_distance_km is not None else float(r.mandi.default_distance_km)
        profit = calculate_net_profit(
            modal_price=float(r.modal_price),
            quantity_quintals=quantity,
            distance_km=dist,
            cost_per_km=cost_per_km,
            explicit_transport_cost=custom_transport_cost,
        )
        enriched.append(
            MandiPriceItem(
                price_id=r.id,
                mandi_id=r.mandi_id,
                mandi_name=r.mandi.name,
                mandi_code=r.mandi.code,
                district_id=r.mandi.district_id,
                district_name=r.mandi.district.name,
                state=r.mandi.district.state,
                crop_id=r.crop_id,
                crop_name=r.crop.name,
                crop_icon=r.crop.icon_key,
                min_price=float(r.min_price),
                max_price=float(r.max_price),
                modal_price=float(r.modal_price),
                previous_modal_price=float(r.previous_modal_price) if r.previous_modal_price is not None else None,
                price_change=float(r.price_change),
                price_change_pct=float(r.price_change_pct),
                price_date=r.price_date,
                data_source=r.data_source,
                is_demo_data=r.is_demo_data,
                ingested_at=r.ingested_at,
                default_distance_km=float(r.mandi.default_distance_km),
                sparkline=spark_map.get((r.mandi_id, r.crop_id), [float(r.modal_price)]),
                **profit,
            )
        )

    # Always compute true net-revenue profit_rank across filtered items
    by_profit = sorted(enriched, key=lambda x: (x.net_revenue, x.modal_price), reverse=True)
    for idx, item in enumerate(by_profit, start=1):
        item.profit_rank = idx

    reverse = sort_dir.lower() == "desc"
    sort_key_map = {
        "net_revenue": lambda x: x.net_revenue,
        "modal_price": lambda x: x.modal_price,
        "min_price": lambda x: x.min_price,
        "max_price": lambda x: x.max_price,
        "district": lambda x: x.district_name.lower(),
        "mandi": lambda x: x.mandi_name.lower(),
        "change": lambda x: x.price_change_pct,
    }
    sorter = sort_key_map.get(sort_by, sort_key_map["net_revenue"])
    sorted_items = sorted(enriched, key=sorter, reverse=reverse)

    total = len(sorted_items)
    start = (page - 1) * page_size
    paginated = sorted_items[start : start + page_size]

    return PriceListResponse(
        items=paginated,
        total=total,
        page=page,
        page_size=page_size,
        assumptions={
            "quantity_quintals": quantity,
            "cost_per_km_inr": cost_per_km,
            "transport_mode": "manual_total" if custom_transport_cost is not None else "per_km_estimate",
            "excluded_costs": "Loading/unloading labor, mandi cess, and packaging fees are excluded unless factored into transport cost.",
        },
        data_mode=settings.MARKET_DATA_MODE,
    )


@router.get("/prices/compare")
def compare_mandis(
    crop_id: int,
    mandi_ids: str = Query(..., description="Comma-separated list of up to 3 mandi IDs"),
    quantity: float = Query(50.0, gt=0, le=100000),
    cost_per_km: float = Query(18.0, ge=0, le=5000),
    distances: Optional[str] = Query(None, description="Optional comma-separated distances matching mandi_ids"),
    transport_costs: Optional[str] = Query(None, description="Optional comma-separated explicit transport costs matching mandi_ids"),
    db: Session = Depends(get_db),
):
    try:
        parsed_ids = [int(x.strip()) for x in mandi_ids.split(",") if x.strip()]
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid mandi_ids format.") from exc

    if not parsed_ids or len(parsed_ids) > 3:
        raise HTTPException(status_code=400, detail="Select between 1 and 3 mandis to compare.")

    dist_list = [float(x) if x.strip() != "" else None for x in distances.split(",")] if distances else []
    cost_list = [float(x) if x.strip() != "" else None for x in transport_costs.split(",")] if transport_costs else []

    crop = db.query(Crop).filter(Crop.id == crop_id).first()
    if not crop:
        raise HTTPException(status_code=404, detail="Crop not found.")

    records = (
        db.query(CropPrice)
        .options(joinedload(CropPrice.mandi).joinedload(Mandi.district))
        .filter(CropPrice.crop_id == crop_id, CropPrice.mandi_id.in_(parsed_ids))
        .all()
    )
    record_by_mandi = {r.mandi_id: r for r in records}

    results = []
    for idx, m_id in enumerate(parsed_ids):
        r = record_by_mandi.get(m_id)
        if not r:
            continue
        dist = dist_list[idx] if idx < len(dist_list) and dist_list[idx] is not None else float(r.mandi.default_distance_km)
        explicit_cost = cost_list[idx] if idx < len(cost_list) else None

        profit = calculate_net_profit(
            modal_price=float(r.modal_price),
            quantity_quintals=quantity,
            distance_km=dist,
            cost_per_km=cost_per_km,
            explicit_transport_cost=explicit_cost,
        )
        results.append(
            {
                "mandi_id": r.mandi_id,
                "mandi_name": r.mandi.name,
                "district_name": r.mandi.district.name,
                "state": r.mandi.district.state,
                "crop_id": crop.id,
                "crop_name": crop.name,
                "min_price": float(r.min_price),
                "max_price": float(r.max_price),
                "modal_price": float(r.modal_price),
                "price_change_pct": float(r.price_change_pct),
                "data_source": r.data_source,
                "is_demo_data": r.is_demo_data,
                "ingested_at": r.ingested_at,
                **profit,
            }
        )

    ranked = sorted(results, key=lambda x: (x["net_revenue"], x["modal_price"]), reverse=True)
    for rank, item in enumerate(ranked, start=1):
        item["rank"] = rank
        item["is_recommended"] = rank == 1

    return {
        "crop": {"id": crop.id, "name": crop.name, "icon_key": crop.icon_key},
        "quantity_quintals": quantity,
        "cost_per_km": cost_per_km,
        "comparisons": ranked,
        "best_mandi": ranked[0] if ranked else None,
    }


@router.get("/prices/trends", response_model=PriceTrendResponse)
def get_price_trends(
    crop_id: int,
    mandi_id: Optional[int] = None,
    days: int = Query(30, ge=7, le=180),
    db: Session = Depends(get_db),
):
    crop = db.query(Crop).filter(Crop.id == crop_id).first()
    if not crop:
        raise HTTPException(status_code=404, detail="Crop not found.")

    cutoff = date.today() - timedelta(days=days)
    mandi_name = "All Mandis (Regional Average)"

    if mandi_id:
        mandi = db.query(Mandi).filter(Mandi.id == mandi_id).first()
        if not mandi:
            raise HTTPException(status_code=404, detail="Mandi not found.")
        mandi_name = mandi.name
        rows = (
            db.query(PriceHistory)
            .filter(
                PriceHistory.crop_id == crop_id,
                PriceHistory.mandi_id == mandi_id,
                PriceHistory.recorded_date >= cutoff,
            )
            .order_by(PriceHistory.recorded_date.asc())
            .all()
        )
        points = [
            PriceTrendPoint(
                date=r.recorded_date,
                min_price=float(r.min_price),
                max_price=float(r.max_price),
                modal_price=float(r.modal_price),
            )
            for r in rows
        ]
        source = rows[-1].data_source if rows else "DEMO DATA"
        is_demo = rows[-1].is_demo_data if rows else True
    else:
        agg_rows = (
            db.query(
                PriceHistory.recorded_date,
                func.min(PriceHistory.min_price).label("min_p"),
                func.max(PriceHistory.max_price).label("max_p"),
                func.avg(PriceHistory.modal_price).label("modal_p"),
            )
            .filter(PriceHistory.crop_id == crop_id, PriceHistory.recorded_date >= cutoff)
            .group_by(PriceHistory.recorded_date)
            .order_by(PriceHistory.recorded_date.asc())
            .all()
        )
        points = [
            PriceTrendPoint(
                date=r.recorded_date,
                min_price=round(float(r.min_p), 2),
                max_price=round(float(r.max_p), 2),
                modal_price=round(float(r.modal_p), 2),
            )
            for r in agg_rows
        ]
        source = "DEMO DATA"
        is_demo = True

    return PriceTrendResponse(
        crop_id=crop.id,
        crop_name=crop.name,
        mandi_id=mandi_id,
        mandi_name=mandi_name,
        days=days,
        points=points,
        data_source=source,
        is_demo_data=is_demo,
    )


@router.get("/dashboard/overview")
def get_dashboard_overview(
    crop_id: Optional[int] = None,
    district_id: Optional[int] = None,
    quantity: float = Query(50.0, gt=0),
    cost_per_km: float = Query(18.0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    selected_crop = (
        db.query(Crop).filter(Crop.id == crop_id).first()
        if crop_id
        else db.query(Crop).filter(Crop.name == "Potato").first() or db.query(Crop).first()
    )
    if not selected_crop:
        raise HTTPException(status_code=404, detail="No crops configured in database.")

    target_district_id = district_id if district_id is not None else current_user.preferred_district_id

    price_resp = get_prices(
        crop_id=selected_crop.id,
        district_id=target_district_id,
        quantity=quantity,
        cost_per_km=cost_per_km,
        sort_by="net_revenue",
        sort_dir="desc",
        page=1,
        page_size=50,
        db=db,
    )

    # If district filter returned empty, fall back to all districts for broader visibility
    if not price_resp.items and target_district_id is not None:
        price_resp = get_prices(
            crop_id=selected_crop.id,
            district_id=None,
            quantity=quantity,
            cost_per_km=cost_per_km,
            sort_by="net_revenue",
            sort_dir="desc",
            page=1,
            page_size=50,
            db=db,
        )

    items = price_resp.items
    best_mandi = items[0] if items else None
    avg_modal = round(sum(i.modal_price for i in items) / len(items), 2) if items else 0.0
    max_modal = max((i.modal_price for i in items), default=0.0)
    min_modal = min((i.modal_price for i in items), default=0.0)

    active_alerts_count = (
        db.query(SavedAlert)
        .filter(SavedAlert.user_id == current_user.id, SavedAlert.is_active.is_(True))
        .count()
    )
    unread_triggers_count = (
        db.query(AlertHistory)
        .filter(AlertHistory.user_id == current_user.id, AlertHistory.is_read.is_(False))
        .count()
    )
    watchlist_count = (
        db.query(UserWatchlist)
        .filter(UserWatchlist.user_id == current_user.id)
        .count()
    )

    # Multi-crop summary for Trader view
    multi_crop_summary = []
    all_crops = db.query(Crop).filter(Crop.is_active.is_(True)).limit(8).all()
    for c in all_crops:
        c_prices = db.query(CropPrice).filter(CropPrice.crop_id == c.id).all()
        if c_prices:
            top_p = max(c_prices, key=lambda x: float(x.modal_price))
            avg_p = round(sum(float(x.modal_price) for x in c_prices) / len(c_prices), 2)
            multi_crop_summary.append(
                {
                    "crop_id": c.id,
                    "crop_name": c.name,
                    "icon_key": c.icon_key,
                    "avg_modal_price": avg_p,
                    "highest_modal_price": float(top_p.modal_price),
                    "highest_mandi": top_p.mandi.name if top_p.mandi else "N/A",
                    "price_change_pct": float(top_p.price_change_pct),
                    "mandi_count": len(c_prices),
                }
            )

    return {
        "selected_crop": {
            "id": selected_crop.id,
            "name": selected_crop.name,
            "icon_key": selected_crop.icon_key,
            "category": selected_crop.category,
        },
        "kpi": {
            "average_modal_price": avg_modal,
            "highest_modal_price": max_modal,
            "lowest_modal_price": min_modal,
            "best_mandi": best_mandi,
            "active_alerts_count": active_alerts_count,
            "unread_triggers_count": unread_triggers_count,
            "watchlist_count": watchlist_count,
        },
        "prices": price_resp,
        "multi_crop_summary": multi_crop_summary,
        "data_mode": settings.MARKET_DATA_MODE,
    }
