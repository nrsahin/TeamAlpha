import smtplib, ssl, logging
from email.message import EmailMessage
from flask import current_app
class MailError(Exception): pass

def send_otp_email(to, code):
    cfg = current_app.config
    if cfg["MAIL_DEBUG"]:  # local development only: never enable in production
        logging.warning("DEV OTP for %s: %s", to, code); return
    if not cfg["MAIL_USERNAME"] or not cfg["MAIL_APP_PASSWORD"]:
        raise MailError("Mail is not configured")
    msg = EmailMessage()
    msg["Subject"] = "Your XYZ Mandi verification code"
    msg["From"] = f"XYZ Mandi <{cfg['MAIL_USERNAME']}>"
    msg["To"] = to
    msg.set_content(f"Your XYZ Mandi verification code is {code}.\nIt expires in {cfg['OTP_TTL_MIN']} minutes. If you did not request it, ignore this email.")
    try:
        with smtplib.SMTP("smtp.gmail.com", 587, timeout=15) as s:
            s.starttls(context=ssl.create_default_context())
            s.login(cfg["MAIL_USERNAME"], cfg["MAIL_APP_PASSWORD"])
            s.send_message(msg)
    except (smtplib.SMTPException, OSError) as e:
        raise MailError(str(e))
