import hmac, hashlib, re, secrets
from datetime import timedelta
from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import create_access_token, jwt_required, get_jwt_identity
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, InvalidHashError
from ..models import db, User, Otp, now
from .. import mailer

bp = Blueprint("auth", __name__, url_prefix="/api/auth")
ph = PasswordHasher()
EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

def _hash(email, code):
    return hmac.new(current_app.config["SECRET_KEY"].encode(), f"{email}:{code}".encode(), hashlib.sha256).hexdigest()

def issue_otp(email):
    last = Otp.query.filter_by(email=email).order_by(Otp.created_at.desc()).first()
    if last and now() - last.created_at < timedelta(seconds=60):
        return jsonify(error="Please wait 60 seconds before requesting another code"), 429
    code = f"{secrets.randbelow(10**6):06d}"
    Otp.query.filter_by(email=email).delete()
    db.session.add(Otp(email=email, code_hash=_hash(email, code),
                       expires_at=now() + timedelta(minutes=current_app.config["OTP_TTL_MIN"])))
    db.session.commit()
    try:
        mailer.send_otp_email(email, code)
    except mailer.MailError:
        current_app.logger.exception("OTP email failed")
        return jsonify(error="Could not send verification email. Try again later."), 503
    return None

def _body():
    d = request.get_json(silent=True) or {}
    return {k: (v.strip() if isinstance(v, str) else v) for k, v in d.items()}

def _token(user):
    return create_access_token(identity=str(user.id), additional_claims={"role": user.role})

@bp.post("/register")
def register():
    d = _body(); email = (d.get("email") or "").lower()
    name, pw, role = d.get("name", ""), d.get("password", ""), d.get("role", "farmer")
    if not name or not EMAIL.match(email): return jsonify(error="Valid name and email required"), 400
    if len(pw) < 8: return jsonify(error="Password must be at least 8 characters"), 400
    if role not in ("farmer", "trader"): return jsonify(error="Role must be farmer or trader"), 400
    u = User.query.filter_by(email=email).first()
    if u and u.is_verified: return jsonify(error="Email already registered"), 409
    if not u: u = User(email=email)
    u.name, u.role, u.password_hash = name, role, ph.hash(pw)
    db.session.add(u); db.session.commit()
    err = issue_otp(email)
    return err or (jsonify(message="Verification code sent", email=email), 201)

@bp.post("/verify-otp")
def verify_otp():
    d = _body(); email = (d.get("email") or "").lower(); code = str(d.get("otp") or "")
    otp = Otp.query.filter_by(email=email).order_by(Otp.created_at.desc()).first()
    if not otp or otp.expires_at < now(): return jsonify(error="Code expired. Request a new one."), 400
    if otp.attempts >= 5: return jsonify(error="Too many attempts. Request a new code."), 429
    otp.attempts += 1; db.session.commit()
    if not hmac.compare_digest(otp.code_hash, _hash(email, code)):
        return jsonify(error=f"Incorrect code. {5 - otp.attempts} attempts left."), 400
    u = User.query.filter_by(email=email).first()
    if not u: return jsonify(error="Account not found"), 404
    u.is_verified = True; db.session.delete(otp); db.session.commit()
    return jsonify(token=_token(u), user=u.to_dict())

@bp.post("/resend-otp")
def resend():
    email = (_body().get("email") or "").lower()
    u = User.query.filter_by(email=email, is_verified=False).first()
    if not u: return jsonify(message="If the account exists, a code was sent")
    return issue_otp(email) or jsonify(message="Verification code sent")

@bp.post("/login")
def login():
    d = _body(); email = (d.get("email") or "").lower()
    u = User.query.filter_by(email=email).first()
    try:
        ok = bool(u) and ph.verify(u.password_hash, d.get("password", ""))
    except (VerifyMismatchError, InvalidHashError):
        ok = False
    if not ok: return jsonify(error="Invalid email or password"), 401
    if not u.is_verified:
        err = issue_otp(email)
        return err or (jsonify(error="Email not verified. A new code was sent.", needs_otp=True), 403)
    return jsonify(token=_token(u), user=u.to_dict())

@bp.get("/me")
@jwt_required()
def me():
    u = db.session.get(User, int(get_jwt_identity()))
    return (jsonify(user=u.to_dict()) if u else (jsonify(error="Not found"), 404))

@bp.post("/logout")
@jwt_required()
def logout():  # stateless JWT: client discards the token
    return jsonify(message="Logged out")
