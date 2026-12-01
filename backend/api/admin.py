import csv
import io
from datetime import date
from decimal import Decimal
from typing import List
from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload
from api.deps import require_roles
from database.session import get_db
from models.entities import (
    AuditLog,
    Crop,
    CropPrice,
    District,
    Mandi,
    PriceHistory,
    User,
    UserRole,
)
from schemas.schemas import AdminCropCreate, AdminMandiCreate, AdminPriceUpsert, CropOut
from services.ingestion_service import ingest_price_record

router = APIRouter(
    prefix="/admin",
    tags=["Administrator Console"],
    dependencies=[Depends(require_roles(["admin"]))],
)


@router.get("/overview")
def admin_overview(db: Session = Depends(get_db)):
    total_users = db.query(User).count()
    demo_users = db.query(User).filter(User.is_demo.is_(True)).count()

    role_counts = dict(
        db.query(UserRole.role_id, func.count(UserRole.id)).group_by(UserRole.role_id).all()
    )
    from models.entities import Role
    roles_map = {r.id: r.name for r in db.query(Role).all()}
    users_by_role = {roles_map.get(rid, "unknown"): cnt for rid, cnt in role_counts.items()}

    total_mandis = db.query(Mandi).count()
    total_districts = db.query(District).count()
    total_crops = db.query(Crop).count()
    active_price_records = db.query(CropPrice).count()
    historical_records = db.query(PriceHistory).count()
    latest_ingestion = db.query(func.max(CropPrice.ingested_at)).scalar()

    recent_logs = (
        db.query(AuditLog)
        .order_by(AuditLog.created_at.desc())
        .limit(15)
        .all()
    )

    return {
        "metrics": {
            "total_users": total_users,
            "farmers_count": users_by_role.get("farmer", 0),
            "traders_count": users_by_role.get("trader", 0),
            "admins_count": users_by_role.get("admin", 0),
            "demo_users_count": demo_users,
            "total_mandis": total_mandis,
            "total_districts": total_districts,
            "total_crops": total_crops,
            "active_price_records": active_price_records,
            "historical_records": historical_records,
            "latest_ingestion_at": latest_ingestion,
        },
        "recent_audit_logs": [
            {
                "id": l.id,
                "action": l.action,
                "entity_type": l.entity_type,
                "details": l.details,
                "created_at": l.created_at,
            }
            for l in recent_logs
        ],
    }


# --- Crop CRUD ---
@router.get("/crops", response_model=List[CropOut])
def admin_list_crops(db: Session = Depends(get_db)):
    return db.query(Crop).order_by(Crop.id.asc()).all()


@router.post("/crops", response_model=CropOut, status_code=status.HTTP_201_CREATED)
def admin_create_crop(payload: AdminCropCreate, admin_user: User = Depends(require_roles(["admin"])), db: Session = Depends(get_db)):
    existing = db.query(Crop).filter(Crop.name.ilike(payload.name.strip())).first()
    if existing:
        raise HTTPException(status_code=409, detail="Crop with this name already exists.")

    crop = Crop(
        name=payload.name.strip(),
        local_name_hi=payload.local_name_hi,
        local_name_bn=payload.local_name_bn,
        category=payload.category,
        icon_key=payload.icon_key,
        unit=payload.unit,
    )
    db.add(crop)
    db.add(AuditLog(user_id=admin_user.id, action="ADMIN_CREATE_CROP", entity_type="crop", details=f"Created crop {crop.name}"))
    db.commit()
    db.refresh(crop)
    return crop


@router.delete("/crops/{crop_id}", status_code=status.HTTP_204_NO_CONTENT)
def admin_delete_crop(crop_id: int, admin_user: User = Depends(require_roles(["admin"])), db: Session = Depends(get_db)):
    crop = db.query(Crop).filter(Crop.id == crop_id).first()
    if not crop:
        raise HTTPException(status_code=404, detail="Crop not found.")
    name = crop.name
    db.delete(crop)
    db.add(AuditLog(user_id=admin_user.id, action="ADMIN_DELETE_CROP", entity_type="crop", details=f"Deleted crop {name}"))
    db.commit()
    return None


# --- Mandi CRUD ---
@router.post("/mandis", status_code=status.HTTP_201_CREATED)
def admin_create_mandi(payload: AdminMandiCreate, admin_user: User = Depends(require_roles(["admin"])), db: Session = Depends(get_db)):
    district = db.query(District).filter(District.id == payload.district_id).first()
    if not district:
        raise HTTPException(status_code=404, detail="District not found.")
    existing = db.query(Mandi).filter(Mandi.code == payload.code.strip().upper()).first()
    if existing:
        raise HTTPException(status_code=409, detail="Mandi code already exists.")

    mandi = Mandi(
        name=payload.name.strip(),
        code=payload.code.strip().upper(),
        district_id=payload.district_id,
        address=payload.address,
        default_distance_km=Decimal(str(payload.default_distance_km)),
    )
    db.add(mandi)
    db.add(AuditLog(user_id=admin_user.id, action="ADMIN_CREATE_MANDI", entity_type="mandi", details=f"Created mandi {mandi.name}"))
    db.commit()
    db.refresh(mandi)
    return {"id": mandi.id, "name": mandi.name, "code": mandi.code, "district_id": mandi.district_id}


@router.delete("/mandis/{mandi_id}", status_code=status.HTTP_204_NO_CONTENT)
def admin_delete_mandi(mandi_id: int, admin_user: User = Depends(require_roles(["admin"])), db: Session = Depends(get_db)):
    mandi = db.query(Mandi).filter(Mandi.id == mandi_id).first()
    if not mandi:
        raise HTTPException(status_code=404, detail="Mandi not found.")
    name = mandi.name
    db.delete(mandi)
    db.add(AuditLog(user_id=admin_user.id, action="ADMIN_DELETE_MANDI", entity_type="mandi", details=f"Deleted mandi {name}"))
    db.commit()
    return None


# --- Price Management & CSV Ingestion ---
@router.post("/prices")
def admin_upsert_price(payload: AdminPriceUpsert, admin_user: User = Depends(require_roles(["admin"])), db: Session = Depends(get_db)):
    mandi = db.query(Mandi).filter(Mandi.id == payload.mandi_id).first()
    crop = db.query(Crop).filter(Crop.id == payload.crop_id).first()
    if not mandi or not crop:
        raise HTTPException(status_code=404, detail="Invalid mandi_id or crop_id.")

    try:
        cp = ingest_price_record(
            db=db,
            mandi_id=payload.mandi_id,
            crop_id=payload.crop_id,
            min_price=payload.min_price,
            max_price=payload.max_price,
            modal_price=payload.modal_price,
            price_date=payload.price_date,
            data_source=payload.data_source,
            is_demo_data=payload.is_demo_data,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    db.add(
        AuditLog(
            user_id=admin_user.id,
            action="ADMIN_INGEST_PRICE",
            entity_type="crop_price",
            details=f"{crop.name} @ {mandi.name}: Modal ₹{payload.modal_price} ({payload.price_date})",
        )
    )
    db.commit()
    return {"message": "Price record ingested and alerts evaluated.", "price_id": cp.id}


@router.get("/prices/export")
def admin_export_prices_csv(db: Session = Depends(get_db)):
    rows = (
        db.query(CropPrice)
        .options(joinedload(CropPrice.mandi).joinedload(Mandi.district), joinedload(CropPrice.crop))
        .order_by(Crop.name.asc(), Mandi.name.asc())
        .all()
    )
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["mandi_code", "mandi_name", "district", "crop_name", "min_price", "max_price", "modal_price", "price_date", "data_source"])
    for r in rows:
        writer.writerow([
            r.mandi.code,
            r.mandi.name,
            r.mandi.district.name,
            r.crop.name,
            float(r.min_price),
            float(r.max_price),
            float(r.modal_price),
            r.price_date.isoformat(),
            r.data_source,
        ])
    return Response(
        content=output.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=xyz_mandi_prices_export.csv"},
    )


@router.post("/prices/import")
async def admin_import_prices_csv(
    file: UploadFile = File(...),
    admin_user: User = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    content = (await file.read()).decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(content))

    mandis_by_code = {m.code.upper(): m for m in db.query(Mandi).all()}
    crops_by_name = {c.name.lower(): c for c in db.query(Crop).all()}

    imported = 0
    errors = []
    for idx, row in enumerate(reader, start=2):
        try:
            m_code = (row.get("mandi_code") or "").strip().upper()
            c_name = (row.get("crop_name") or "").strip().lower()
            mandi = mandis_by_code.get(m_code)
            crop = crops_by_name.get(c_name)
            if not mandi or not crop:
                errors.append(f"Row {idx}: Unknown mandi_code '{m_code}' or crop_name '{c_name}'")
                continue

            min_p = float(row["min_price"])
            max_p = float(row["max_price"])
            modal_p = float(row["modal_price"])
            p_date = date.fromisoformat((row.get("price_date") or date.today().isoformat()).strip())
            source = (row.get("data_source") or "CSV_IMPORT_DEMO").strip()

            ingest_price_record(
                db=db,
                mandi_id=mandi.id,
                crop_id=crop.id,
                min_price=min_p,
                max_price=max_p,
                modal_price=modal_p,
                price_date=p_date,
                data_source=source,
                is_demo_data=True,
            )
            imported += 1
        except Exception as exc:
            errors.append(f"Row {idx}: {exc}")

    db.add(
        AuditLog(
            user_id=admin_user.id,
            action="ADMIN_CSV_IMPORT",
            entity_type="crop_price",
            details=f"Imported {imported} rows with {len(errors)} errors from {file.filename}",
        )
    )
    db.commit()
    return {"imported_count": imported, "error_count": len(errors), "errors": errors[:15]}


# --- User Management ---
@router.get("/users")
def admin_list_users(db: Session = Depends(get_db)):
    users = db.query(User).options(joinedload(User.roles).joinedload(UserRole.role)).order_by(User.id.asc()).all()
    return [
        {
            "id": u.id,
            "full_name": u.full_name,
            "email": u.email,
            "roles": [ur.role.name for ur in u.roles if ur.role],
            "is_active": u.is_active,
            "is_demo": u.is_demo,
            "last_login_at": u.last_login_at,
            "created_at": u.created_at,
        }
        for u in users
    ]


@router.patch("/users/{user_id}/toggle-active")
def admin_toggle_user_active(user_id: int, admin_user: User = Depends(require_roles(["admin"])), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    if user.id == admin_user.id:
        raise HTTPException(status_code=400, detail="Administrators cannot deactivate their own account.")

    user.is_active = not user.is_active
    db.add(
        AuditLog(
            user_id=admin_user.id,
            action="ADMIN_TOGGLE_USER",
            entity_type="user",
            details=f"Set user {user.email} is_active={user.is_active}",
        )
    )
    db.commit()
    return {"id": user.id, "email": user.email, "is_active": user.is_active}
