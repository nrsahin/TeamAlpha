from datetime import timedelta
from decimal import Decimal, InvalidOperation
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from ..models import db, Crop, District, Mandi, Price, Alert, now

bp = Blueprint("data", __name__, url_prefix="/api")
f = lambda v: float(v) if v is not None else None

@bp.get("/health")
def health(): return jsonify(status="ok")

@bp.get("/crops")
def crops(): return jsonify([{"id": c.id, "name": c.name} for c in Crop.query.order_by(Crop.name)])

@bp.get("/districts")
def districts(): return jsonify([{"id": d.id, "name": d.name} for d in District.query.order_by(District.name)])

@bp.get("/mandis")
def mandis():
    q = Mandi.query
    if request.args.get("district_id"): q = q.filter_by(district_id=request.args.get("district_id", type=int))
    return jsonify([{"id": m.id, "name": m.name, "district_id": m.district_id, "district": m.district.name, "distance_km": f(m.distance_km)} for m in q.order_by(Mandi.name)])

@bp.get("/prices")
def prices():
    crop_id = request.args.get("crop_id", type=int)
    if not crop_id: return jsonify(error="crop_id required"), 400
    q = Mandi.query
    if request.args.get("district_id"): q = q.filter_by(district_id=request.args.get("district_id", type=int))
    if request.args.get("mandi_id"): q = q.filter_by(id=request.args.get("mandi_id", type=int))
    out = []
    for m in q:
        rows = Price.query.filter_by(crop_id=crop_id, mandi_id=m.id).order_by(Price.price_date.desc()).limit(2).all()
        if not rows: continue
        cur = rows[0]; prev = rows[1] if len(rows) > 1 else None
        out.append({"mandi_id": m.id, "mandi": m.name, "district": m.district.name,
            "min": f(cur.min_price), "max": f(cur.max_price), "modal": f(cur.modal_price),
            "change": f(cur.modal_price - prev.modal_price) if prev else 0,
            "price_date": cur.price_date.isoformat(), "updated_at": cur.updated_at.isoformat(),
            "source": cur.source, "status": "DEMO" if cur.is_demo else "LIVE"})
    return jsonify(out)

@bp.get("/prices/trends")
def trends():
    crop_id = request.args.get("crop_id", type=int); mandi_id = request.args.get("mandi_id", type=int)
    days = min(request.args.get("days", 30, type=int), 365)
    if not crop_id or not mandi_id: return jsonify(error="crop_id and mandi_id required"), 400
    since = now().date() - timedelta(days=days)
    rows = Price.query.filter(Price.crop_id == crop_id, Price.mandi_id == mandi_id, Price.price_date >= since).order_by(Price.price_date).all()
    return jsonify([{"date": r.price_date.isoformat(), "min": f(r.min_price), "max": f(r.max_price), "modal": f(r.modal_price)} for r in rows])

@bp.get("/prices/compare")
def compare():
    try:
        crop_id = request.args.get("crop_id", type=int)
        ids = [int(x) for x in request.args.get("mandi_ids", "").split(",") if x]
        dist = [Decimal(x) for x in request.args.get("distances", "").split(",") if x]
        qty = Decimal(request.args.get("quantity", "0"))
        per_km = request.args.get("cost_per_km"); totals = request.args.get("transport_costs")
        per_km = Decimal(per_km) if per_km else None
        totals = [Decimal(x) for x in totals.split(",")] if totals else None
    except (InvalidOperation, ValueError):
        return jsonify(error="Invalid numeric input"), 400
    if not crop_id or not 1 <= len(ids) <= 3 or qty <= 0: return jsonify(error="crop_id, 1-3 mandi_ids and quantity > 0 required"), 400
    if per_km is None and totals is None: return jsonify(error="Provide cost_per_km (with distances) or transport_costs"), 400
    if per_km is not None and len(dist) != len(ids): return jsonify(error="distances must match mandi_ids"), 400
    if totals is not None and len(totals) != len(ids): return jsonify(error="transport_costs must match mandi_ids"), 400
    res = []
    for i, mid in enumerate(ids):
        m = db.session.get(Mandi, mid)
        p = Price.query.filter_by(crop_id=crop_id, mandi_id=mid).order_by(Price.price_date.desc()).first()
        if not m or not p: return jsonify(error=f"No price data for mandi {mid}"), 404
        cost = per_km * dist[i] if per_km is not None else totals[i]
        gross = p.modal_price * qty; net = gross - cost
        res.append({"mandi_id": mid, "mandi": m.name, "district": m.district.name, "modal": f(p.modal_price),
            "distance_km": f(dist[i]) if dist else None, "transport_cost": f(cost), "quantity": f(qty),
            "gross_revenue": f(gross), "net_revenue": f(net), "net_per_quintal": f(net / qty), "status": "DEMO" if p.is_demo else "LIVE"})
    res.sort(key=lambda r: r["net_revenue"], reverse=True)
    for rank, r in enumerate(res, 1): r["rank"] = rank
    return jsonify(results=res, best_mandi=res[0]["mandi"],
        note="Excludes loading, commission and market fees unless entered by the user.")

def _alert_from(d, a):
    try:
        a.crop_id = int(d["crop_id"]); a.mandi_id = int(d["mandi_id"]) if d.get("mandi_id") else None
        a.target_price = Decimal(str(d["target_price"])); a.condition = d["condition"]
    except (KeyError, ValueError, InvalidOperation): return False
    return a.condition in ("above", "below") and a.target_price > 0 and db.session.get(Crop, a.crop_id) is not None

@bp.get("/alerts")
@jwt_required()
def alerts_list():
    return jsonify([a.to_dict() for a in Alert.query.filter_by(user_id=int(get_jwt_identity()))])

@bp.post("/alerts")
@jwt_required()
def alerts_create():
    a = Alert(user_id=int(get_jwt_identity()))
    if not _alert_from(request.get_json(silent=True) or {}, a): return jsonify(error="Invalid alert"), 400
    db.session.add(a); db.session.commit(); return jsonify(a.to_dict()), 201

@bp.put("/alerts/<int:aid>")
@jwt_required()
def alerts_update(aid):
    a = Alert.query.filter_by(id=aid, user_id=int(get_jwt_identity())).first_or_404()
    d = request.get_json(silent=True) or {}
    if not _alert_from(d, a): return jsonify(error="Invalid alert"), 400
    a.active = bool(d.get("active", a.active)); db.session.commit(); return jsonify(a.to_dict())

@bp.delete("/alerts/<int:aid>")
@jwt_required()
def alerts_delete(aid):
    a = Alert.query.filter_by(id=aid, user_id=int(get_jwt_identity())).first_or_404()
    db.session.delete(a); db.session.commit(); return jsonify(message="Deleted")


@bp.get("/market/snapshot")
def snapshot():
    """Everything the dashboard needs in one request (kind to slow mobile data)."""
    since = now().date() - timedelta(days=29)
    crops = Crop.query.order_by(Crop.id).all()
    mandis = {m.id: m for m in Mandi.query.all()}
    rows = Price.query.filter(Price.price_date >= since).order_by(Price.price_date).all()
    groups, agg = {}, {}
    for r in rows:
        groups.setdefault((r.crop_id, r.mandi_id), []).append(r)
        a = agg.setdefault((r.crop_id, r.price_date), [0.0, 0.0, 0.0, 0])
        a[0] += f(r.min_price); a[1] += f(r.max_price); a[2] += f(r.modal_price); a[3] += 1
    records = []
    for (cid, mid), lst in groups.items():
        m = mandis.get(mid)
        if not m: continue
        cur = lst[-1]; prev = lst[-2] if len(lst) > 1 else None
        pc = f(cur.modal_price); pp = f(prev.modal_price) if prev else None
        records.append({"crop_id": cid, "mandi_id": mid, "mandi": m.name, "district": m.district.name,
            "distance_km": f(m.distance_km), "min": f(cur.min_price), "max": f(cur.max_price), "modal": pc,
            "change": round(pc - pp, 2) if pp else 0, "change_pct": round((pc - pp) / pp * 100, 2) if pp else 0,
            "history7": [f(x.modal_price) for x in lst[-7:]], "price_date": cur.price_date.isoformat(),
            "source": cur.source, "status": "DEMO" if cur.is_demo else "LIVE"})
    series = {}
    for key in sorted(agg):
        a = agg[key]
        series.setdefault(str(key[0]), []).append({"date": key[1].isoformat(), "min": round(a[0] / a[3], 2),
            "max": round(a[1] / a[3], 2), "modal": round(a[2] / a[3], 2)})
    return jsonify(crops=[{"id": c.id, "name": c.name} for c in crops], records=records, series=series,
        as_of=max((r["price_date"] for r in records), default=None),
        status="DEMO" if any(r["status"] == "DEMO" for r in records) else "LIVE")
