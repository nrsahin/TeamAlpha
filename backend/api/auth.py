from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from api.deps import get_current_user, get_user_roles
from core.config import settings
from core.rate_limit import enforce_auth_rate_limit
from core.security import (
    create_access_token,
    create_refresh_token_raw,
    hash_password,
    hash_token,
    verify_password,
)
from database.session import get_db
from models.entities import AuditLog, District, RefreshToken, Role, User, UserRole
from schemas.schemas import (
    LoginRequest,
    RefreshTokenRequest,
    RegisterRequest,
    TokenResponse,
    UserProfileResponse,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _build_user_profile(user: User) -> UserProfileResponse:
    roles = get_user_roles(user)
    primary = "admin" if "admin" in roles else ("trader" if "trader" in roles else (roles[0] if roles else "farmer"))
    return UserProfileResponse(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        phone=user.phone,
        roles=roles,
        primary_role=primary,
        preferred_district_id=user.preferred_district_id,
        preferred_district_name=user.preferred_district.name if user.preferred_district else None,
        preferred_language=user.preferred_language,
        is_demo=user.is_demo,
        last_login_at=user.last_login_at,
    )


def _log_audit(db: Session, user_id: int | None, action: str, details: str, request: Request):
    ip = request.client.host if request.client else "unknown"
    db.add(AuditLog(user_id=user_id, action=action, entity_type="auth", details=details, ip_address=ip))


@router.post("/login", response_model=TokenResponse, dependencies=[Depends(enforce_auth_rate_limit)])
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        _log_audit(db, user.id if user else None, "LOGIN_FAILED", f"Failed login for {payload.email}", request)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email address or password.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated. Contact an administrator.",
        )

    roles = get_user_roles(user)
    access_token = create_access_token(subject=str(user.id), roles=roles, extra_claims={"is_demo": user.is_demo})
    raw_refresh, token_hash, expires_at = create_refresh_token_raw()

    db.add(RefreshToken(user_id=user.id, token_hash=token_hash, expires_at=expires_at))
    user.last_login_at = datetime.now(timezone.utc)
    _log_audit(db, user.id, "LOGIN_SUCCESS", f"User logged in (demo={user.is_demo})", request)
    db.commit()
    db.refresh(user)

    return TokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=_build_user_profile(user),
    )


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED, dependencies=[Depends(enforce_auth_rate_limit)])
def register(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    normalized_email = payload.email.lower().strip()
    existing = db.query(User).filter(User.email == normalized_email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    role_obj = db.query(Role).filter(Role.name == payload.role).first()
    if not role_obj:
        role_obj = Role(name=payload.role, description=f"{payload.role.title()} role")
        db.add(role_obj)
        db.flush()

    district_id = payload.preferred_district_id
    if not district_id:
        first_dist = db.query(District).first()
        district_id = first_dist.id if first_dist else None

    user = User(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        password_hash=hash_password(payload.password),
        phone=payload.phone,
        preferred_district_id=district_id,
        is_demo=False,
        last_login_at=datetime.now(timezone.utc),
    )
    db.add(user)
    db.flush()

    db.add(UserRole(user_id=user.id, role_id=role_obj.id))

    roles = [payload.role]
    access_token = create_access_token(subject=str(user.id), roles=roles, extra_claims={"is_demo": False})
    raw_refresh, token_hash, expires_at = create_refresh_token_raw()
    db.add(RefreshToken(user_id=user.id, token_hash=token_hash, expires_at=expires_at))

    _log_audit(db, user.id, "USER_REGISTERED", f"New {payload.role} registered: {normalized_email}", request)
    db.commit()
    db.refresh(user)

    return TokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=_build_user_profile(user),
    )


@router.post("/refresh", response_model=TokenResponse)
def refresh_token(payload: RefreshTokenRequest, request: Request, db: Session = Depends(get_db)):
    incoming_hash = hash_token(payload.refresh_token)
    stored = db.query(RefreshToken).filter(RefreshToken.token_hash == incoming_hash).first()

    if not stored:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token.")

    now = datetime.now(timezone.utc)
    expires_at = stored.expires_at if stored.expires_at.tzinfo else stored.expires_at.replace(tzinfo=timezone.utc)

    if stored.revoked or expires_at < now:
        # Revoke all active tokens for user on reuse detection
        if stored.revoked:
            db.query(RefreshToken).filter(RefreshToken.user_id == stored.user_id).update({"revoked": True})
            db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token expired or revoked.")

    user = db.query(User).filter(User.id == stored.user_id, User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive.")

    # Rotate refresh token
    new_raw, new_hash, new_expires = create_refresh_token_raw()
    stored.revoked = True
    stored.replaced_by_hash = new_hash
    db.add(RefreshToken(user_id=user.id, token_hash=new_hash, expires_at=new_expires))

    roles = get_user_roles(user)
    new_access = create_access_token(subject=str(user.id), roles=roles, extra_claims={"is_demo": user.is_demo})
    db.commit()

    return TokenResponse(
        access_token=new_access,
        refresh_token=new_raw,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=_build_user_profile(user),
    )


@router.post("/logout")
def logout(payload: RefreshTokenRequest | None = None, request: Request = None, db: Session = Depends(get_db)):
    if payload and payload.refresh_token:
        token_hash = hash_token(payload.refresh_token)
        stored = db.query(RefreshToken).filter(RefreshToken.token_hash == token_hash).first()
        if stored:
            stored.revoked = True
            _log_audit(db, stored.user_id, "LOGOUT", "Refresh token revoked on logout", request)
            db.commit()
    return {"message": "Successfully logged out."}


@router.get("/me", response_model=UserProfileResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return _build_user_profile(current_user)
