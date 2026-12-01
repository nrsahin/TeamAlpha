from datetime import date, datetime, timezone
from decimal import Decimal
from sqlalchemy.orm import Session
from models.entities import AlertHistory, Crop, CropPrice, Mandi, PriceHistory, SavedAlert


def evaluate_price_alerts(db: Session, mandi_id: int, crop_id: int, modal_price: float) -> int:
    """
    Evaluates all active SavedAlerts matching the ingested (mandi_id, crop_id)
    and writes AlertHistory notifications when thresholds are crossed.
    """
    mandi = db.query(Mandi).filter(Mandi.id == mandi_id).first()
    crop = db.query(Crop).filter(Crop.id == crop_id).first()
    if not mandi or not crop:
        return 0

    alerts = (
        db.query(SavedAlert)
        .filter(
            SavedAlert.is_active.is_(True),
            SavedAlert.crop_id == crop_id,
        )
        .all()
    )

    triggered_count = 0
    now = datetime.now(timezone.utc)

    for alert in alerts:
        if alert.mandi_id and alert.mandi_id != mandi_id:
            continue
        if alert.district_id and alert.district_id != mandi.district_id:
            continue

        target = float(alert.target_price)
        matched = False
        if alert.condition_type == "ABOVE" and modal_price >= target:
            matched = True
        elif alert.condition_type == "BELOW" and modal_price <= target:
            matched = True

        if matched:
            direction_word = "reached/exceeded" if alert.condition_type == "ABOVE" else "dropped to/below"
            msg = (
                f"{crop.name} modal price at {mandi.name} {direction_word} "
                f"₹{modal_price:,.2f}/quintal (Target: ₹{target:,.2f})."
            )
            history_entry = AlertHistory(
                alert_id=alert.id,
                user_id=alert.user_id,
                mandi_id=mandi_id,
                crop_id=crop_id,
                triggered_price=Decimal(str(round(modal_price, 2))),
                message=msg,
                is_read=False,
                triggered_at=now,
            )
            alert.last_triggered_at = now
            db.add(history_entry)
            triggered_count += 1

    return triggered_count


def ingest_price_record(
    db: Session,
    mandi_id: int,
    crop_id: int,
    min_price: float,
    max_price: float,
    modal_price: float,
    price_date: date,
    data_source: str = "DEMO DATA",
    is_demo_data: bool = True,
) -> CropPrice:
    """
    Validates and ingests a mandi crop price record:
    1. Preserves historical records in price_history (never overwriting prior dates).
    2. Updates latest snapshot in crop_prices with movement delta.
    3. Evaluates user price alerts against the new modal price.
    """
    if min_price <= 0 or max_price < min_price or not (min_price <= modal_price <= max_price):
        raise ValueError(
            f"Invalid price range: min={min_price}, modal={modal_price}, max={max_price}"
        )

    now = datetime.now(timezone.utc)
    min_dec = Decimal(str(round(min_price, 2)))
    max_dec = Decimal(str(round(max_price, 2)))
    modal_dec = Decimal(str(round(modal_price, 2)))

    # 1. Upsert append-only historical record for the specific recorded_date
    hist = (
        db.query(PriceHistory)
        .filter(
            PriceHistory.mandi_id == mandi_id,
            PriceHistory.crop_id == crop_id,
            PriceHistory.recorded_date == price_date,
        )
        .first()
    )
    if hist:
        hist.min_price = min_dec
        hist.max_price = max_dec
        hist.modal_price = modal_dec
        hist.data_source = data_source
        hist.is_demo_data = is_demo_data
        hist.ingested_at = now
    else:
        hist = PriceHistory(
            mandi_id=mandi_id,
            crop_id=crop_id,
            min_price=min_dec,
            max_price=max_dec,
            modal_price=modal_dec,
            recorded_date=price_date,
            data_source=data_source,
            is_demo_data=is_demo_data,
            ingested_at=now,
        )
        db.add(hist)

    # 2. Update active snapshot in crop_prices if price_date >= current snapshot date
    current = (
        db.query(CropPrice)
        .filter(CropPrice.mandi_id == mandi_id, CropPrice.crop_id == crop_id)
        .first()
    )

    if current:
        if price_date >= current.price_date:
            prev_modal = float(current.modal_price) if price_date > current.price_date else float(current.previous_modal_price or current.modal_price)
            diff = round(modal_price - prev_modal, 2)
            pct = round((diff / prev_modal) * 100, 2) if prev_modal > 0 else 0.0

            current.previous_modal_price = Decimal(str(round(prev_modal, 2)))
            current.min_price = min_dec
            current.max_price = max_dec
            current.modal_price = modal_dec
            current.price_change = Decimal(str(diff))
            current.price_change_pct = Decimal(str(pct))
            current.price_date = price_date
            current.data_source = data_source
            current.is_demo_data = is_demo_data
            current.ingested_at = now
    else:
        current = CropPrice(
            mandi_id=mandi_id,
            crop_id=crop_id,
            min_price=min_dec,
            max_price=max_dec,
            modal_price=modal_dec,
            previous_modal_price=modal_dec,
            price_change=Decimal("0.00"),
            price_change_pct=Decimal("0.00"),
            price_date=price_date,
            data_source=data_source,
            is_demo_data=is_demo_data,
            ingested_at=now,
        )
        db.add(current)

    db.flush()

    # 3. Evaluate alerts
    evaluate_price_alerts(db, mandi_id=mandi_id, crop_id=crop_id, modal_price=modal_price)

    return current
