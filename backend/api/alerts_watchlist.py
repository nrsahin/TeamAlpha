from decimal import Decimal
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload
from api.deps import get_current_user
from database.session import get_db
from models.entities import AlertHistory, Crop, CropPrice, District, Mandi, SavedAlert, User, UserWatchlist
from schemas.schemas import (
    AlertCreate,
    AlertHistoryOut,
    AlertOut,
    AlertUpdate,
    WatchlistCreate,
    WatchlistOut,
)
from services.ingestion_service import evaluate_price_alerts

router = APIRouter(tags=["Alerts & Watchlist"])


def _serialize_alert(a: SavedAlert) -> AlertOut:
    return AlertOut(
        id=a.id,
        crop_id=a.crop_id,
        crop_name=a.crop.name,
        crop_icon=a.crop.icon_key,
        district_id=a.district_id,
        district_name=a.district.name if a.district else None,
        mandi_id=a.mandi_id,
        mandi_name=a.mandi.name if a.mandi else None,
        condition_type=a.condition_type,
        target_price=float(a.target_price),
        is_active=a.is_active,
        last_triggered_at=a.last_triggered_at,
        created_at=a.created_at,
    )


@router.get("/alerts", response_model=List[AlertOut])
def get_user_alerts(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    alerts = (
        db.query(SavedAlert)
        .options(joinedload(SavedAlert.crop), joinedload(SavedAlert.district), joinedload(SavedAlert.mandi))
        .filter(SavedAlert.user_id == current_user.id)
        .order_by(SavedAlert.created_at.desc())
        .all()
    )
    return [_serialize_alert(a) for a in alerts]


@router.post("/alerts", response_model=AlertOut, status_code=status.HTTP_201_CREATED)
def create_alert(payload: AlertCreate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    crop = db.query(Crop).filter(Crop.id == payload.crop_id).first()
    if not crop:
        raise HTTPException(status_code=404, detail="Selected crop does not exist.")

    if payload.mandi_id:
        mandi = db.query(Mandi).filter(Mandi.id == payload.mandi_id).first()
        if not mandi:
            raise HTTPException(status_code=404, detail="Selected mandi does not exist.")
    if payload.district_id:
        dist = db.query(District).filter(District.id == payload.district_id).first()
        if not dist:
            raise HTTPException(status_code=404, detail="Selected district does not exist.")

    alert = SavedAlert(
        user_id=current_user.id,
        crop_id=payload.crop_id,
        district_id=payload.district_id,
        mandi_id=payload.mandi_id,
        condition_type=payload.condition_type,
        target_price=Decimal(str(round(payload.target_price, 2))),
        is_active=True,
    )
    db.add(alert)
    db.flush()

    # Immediately evaluate against current market prices so matching conditions trigger right away
    q = db.query(CropPrice).filter(CropPrice.crop_id == payload.crop_id)
    if payload.mandi_id:
        q = q.filter(CropPrice.mandi_id == payload.mandi_id)
    for cp in q.all():
        evaluate_price_alerts(db, mandi_id=cp.mandi_id, crop_id=cp.crop_id, modal_price=float(cp.modal_price))

    db.commit()
    db.refresh(alert)
    loaded = (
        db.query(SavedAlert)
        .options(joinedload(SavedAlert.crop), joinedload(SavedAlert.district), joinedload(SavedAlert.mandi))
        .filter(SavedAlert.id == alert.id)
        .first()
    )
    return _serialize_alert(loaded)


@router.put("/alerts/{alert_id}", response_model=AlertOut)
def update_alert(
    alert_id: int,
    payload: AlertUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    alert = (
        db.query(SavedAlert)
        .options(joinedload(SavedAlert.crop), joinedload(SavedAlert.district), joinedload(SavedAlert.mandi))
        .filter(SavedAlert.id == alert_id, SavedAlert.user_id == current_user.id)
        .first()
    )
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found.")

    if payload.district_id is not None:
        alert.district_id = payload.district_id if payload.district_id > 0 else None
    if payload.mandi_id is not None:
        alert.mandi_id = payload.mandi_id if payload.mandi_id > 0 else None
    if payload.condition_type is not None:
        alert.condition_type = payload.condition_type
    if payload.target_price is not None:
        alert.target_price = Decimal(str(round(payload.target_price, 2)))
    if payload.is_active is not None:
        alert.is_active = payload.is_active

    db.commit()
    db.refresh(alert)
    return _serialize_alert(alert)


@router.delete("/alerts/{alert_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_alert(alert_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    alert = db.query(SavedAlert).filter(SavedAlert.id == alert_id, SavedAlert.user_id == current_user.id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found.")
    db.delete(alert)
    db.commit()
    return None


@router.get("/alerts/history", response_model=List[AlertHistoryOut])
def get_alert_history(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(AlertHistory)
        .options(joinedload(AlertHistory.crop), joinedload(AlertHistory.mandi))
        .filter(AlertHistory.user_id == current_user.id)
        .order_by(AlertHistory.triggered_at.desc())
        .limit(50)
        .all()
    )
    return [
        AlertHistoryOut(
            id=r.id,
            alert_id=r.alert_id,
            crop_name=r.crop.name if r.crop else None,
            mandi_name=r.mandi.name if r.mandi else None,
            triggered_price=float(r.triggered_price),
            message=r.message,
            is_read=r.is_read,
            triggered_at=r.triggered_at,
        )
        for r in rows
    ]


# --- Watchlist Endpoints ---
@router.get("/watchlist", response_model=List[WatchlistOut])
def get_watchlist(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = (
        db.query(UserWatchlist)
        .options(
            joinedload(UserWatchlist.crop),
            joinedload(UserWatchlist.mandi).joinedload(Mandi.district),
        )
        .filter(UserWatchlist.user_id == current_user.id)
        .order_by(UserWatchlist.created_at.desc())
        .all()
    )
    out = []
    for item in items:
        q = db.query(CropPrice).filter(CropPrice.crop_id == item.crop_id)
        if item.mandi_id:
            q = q.filter(CropPrice.mandi_id == item.mandi_id)
        cp = q.order_by(CropPrice.modal_price.desc()).first()
        out.append(
            WatchlistOut(
                id=item.id,
                crop_id=item.crop_id,
                crop_name=item.crop.name,
                crop_icon=item.crop.icon_key,
                mandi_id=item.mandi_id,
                mandi_name=item.mandi.name if item.mandi else "All Mandis",
                district_name=item.mandi.district.name if item.mandi and item.mandi.district else "All Districts",
                latest_modal_price=float(cp.modal_price) if cp else None,
                price_change_pct=float(cp.price_change_pct) if cp else None,
                notes=item.notes,
                created_at=item.created_at,
            )
        )
    return out


@router.post("/watchlist", response_model=WatchlistOut, status_code=status.HTTP_201_CREATED)
def add_watchlist_item(payload: WatchlistCreate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    existing = (
        db.query(UserWatchlist)
        .filter(
            UserWatchlist.user_id == current_user.id,
            UserWatchlist.crop_id == payload.crop_id,
            UserWatchlist.mandi_id == payload.mandi_id,
        )
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="Item already in your watchlist.")

    entry = UserWatchlist(
        user_id=current_user.id,
        crop_id=payload.crop_id,
        mandi_id=payload.mandi_id,
        notes=payload.notes,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)

    items = get_watchlist(current_user=current_user, db=db)
    return next(i for i in items if i.id == entry.id)


@router.delete("/watchlist/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_watchlist_item(item_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    entry = db.query(UserWatchlist).filter(UserWatchlist.id == item_id, UserWatchlist.user_id == current_user.id).first()
    if not entry:
        raise HTTPException(status_code=404, detail="Watchlist item not found.")
    db.delete(entry)
    db.commit()
    return None
