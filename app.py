import os
from functools import wraps
from flask import Flask, jsonify, request, send_from_directory, session
from flask_cors import CORS
from sqlalchemy.exc import IntegrityError
from werkzeug.security import check_password_hash, generate_password_hash

from models import Application, Drive, User, db

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
FRONTEND_DIR = BASE_DIR

app = Flask(__name__, static_folder=FRONTEND_DIR, static_url_path="")
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "dev-change-this-secret-key")
app.config["SQLALCHEMY_DATABASE_URI"] = f"sqlite:///{os.path.join(BASE_DIR, 'placement.db')}"
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"

CORS(app, supports_credentials=True)
db.init_app(app)


# ---- Helpers ----
def get_current_user():
    user_id = session.get("user_id")
    if not user_id:
        return None
    return db.session.get(User, user_id)


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if not user:
            return jsonify({"error": "Authentication required."}), 401
        return fn(user, *args, **kwargs)
    return wrapper


def admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if not user:
            return jsonify({"error": "Authentication required."}), 401
        if user.role != "admin":
            return jsonify({"error": "Admin access required."}), 403
        return fn(user, *args, **kwargs)
    return wrapper


def seed_data():
    if not User.query.filter_by(email="admin@college.edu").first():
        db.session.add(
            User(
                name="T&P Admin",
                email="admin@college.edu",
                password_hash=generate_password_hash("1234"),
                role="admin",
            )
        )
    if not User.query.filter_by(email="student@college.edu").first():
        db.session.add(
            User(
                name="Aarav Patel",
                email="student@college.edu",
                password_hash=generate_password_hash("1234"),
                role="student",
                branch="CSE",
                cgpa=8.1,
            )
        )
    if Drive.query.count() == 0:
        db.session.add_all([
            Drive(company="TechNova", role="Full-Stack Intern", ctc="6 LPA", min_cgpa=7.0),
            Drive(company="DataPulse", role="Data Analyst", ctc="7.5 LPA", min_cgpa=7.5),
        ])
    db.session.commit()


with app.app_context():
    db.create_all()
    seed_data()


# ---- Frontend Routes ----
@app.get("/")
def serve_index():
    return send_from_directory(FRONTEND_DIR, "index.html")


@app.get("/<path:filename>")
def serve_static(filename):
    file_path = os.path.join(FRONTEND_DIR, filename)
    if os.path.isfile(file_path):
        return send_from_directory(FRONTEND_DIR, filename)
    return jsonify({"error": "Not found"}), 404


# ---- Auth Routes ----
@app.post("/api/register")
def register():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    role = (data.get("role") or "student").strip().lower()

    if not name or not email or len(password) < 4:
        return jsonify({"error": "Name, valid email, and password (min 4 chars) are required."}), 400
    if role not in ("student", "admin"):
        return jsonify({"error": "Invalid role."}), 400
    if User.query.filter_by(email=email).first():
        return jsonify({"error": "Email already registered."}), 409

    branch = None
    cgpa = None
    if role == "student":
        branch = (data.get("branch") or "CSE").strip().upper()
        try:
            cgpa = float(data.get("cgpa", 0))
        except (TypeError, ValueError):
            return jsonify({"error": "Invalid CGPA value."}), 400
        if not (0.0 <= cgpa <= 10.0):
            return jsonify({"error": "CGPA must be between 0 and 10."}), 400

    user = User(
        name=name,
        email=email,
        password_hash=generate_password_hash(password),
        role=role,
        branch=branch,
        cgpa=cgpa,
    )
    db.session.add(user)
    db.session.commit()

    session["user_id"] = user.id
    return jsonify({"user": user.to_dict()}), 201


@app.post("/api/login")
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    expected_role = (data.get("role") or "").strip().lower()

    user = User.query.filter_by(email=email).first()
    if not user or not check_password_hash(user.password_hash, password):
        return jsonify({"error": "Invalid email or password."}), 401

    if expected_role and user.role != expected_role:
        return jsonify({"error": f"This account is registered as {user.role.upper()}. Switch the login tab."}), 403

    session["user_id"] = user.id
    return jsonify({"user": user.to_dict()})


@app.post("/api/logout")
def logout():
    session.pop("user_id", None)
    return jsonify({"message": "Logged out."})


@app.get("/api/me")
def me():
    user = get_current_user()
    return jsonify({"user": user.to_dict() if user else None})


# ---- Drives & Student Routes ----
@app.get("/api/drives")
@login_required
def list_drives(_user):
    drives = Drive.query.order_by(Drive.id.desc()).all()
    return jsonify({"drives": [d.to_dict() for d in drives]})


@app.post("/api/drives/<int:drive_id>/apply")
@login_required
def apply_drive(user, drive_id):
    if user.role != "student":
        return jsonify({"error": "Only students can apply to drives."}), 403

    drive = db.session.get(Drive, drive_id)
    if not drive:
        return jsonify({"error": "Drive not found."}), 404

    if (user.cgpa or 0.0) < drive.min_cgpa:
        return jsonify({"error": f"Minimum CGPA {drive.min_cgpa} required."}), 400

    existing = Application.query.filter_by(drive_id=drive.id, student_id=user.id).first()
    if existing:
        return jsonify({"error": "Already applied to this drive."}), 409

    app_row = Application(drive_id=drive.id, student_id=user.id, status="Applied", schedule="")
    db.session.add(app_row)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "Already applied to this drive."}), 409

    return jsonify({"application": app_row.to_dict()}), 201


@app.get("/api/my-applications")
@login_required
def my_applications(user):
    apps = Application.query.filter_by(student_id=user.id).order_by(Application.id.desc()).all()
    return jsonify({"applications": [a.to_dict() for a in apps]})


# ---- Admin Routes ----
@app.post("/api/drives")
@admin_required
def create_drive(_admin):
    data = request.get_json(silent=True) or {}
    company = (data.get("company") or "").strip()
    role = (data.get("role") or "").strip()
    ctc = (data.get("ctc") or "").strip()

    try:
        min_cgpa = float(data.get("minCgpa", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid minCgpa."}), 400

    if not company or not role or not ctc:
        return jsonify({"error": "Company, role, and CTC are required."}), 400

    drive = Drive(company=company, role=role, ctc=ctc, min_cgpa=min_cgpa)
    db.session.add(drive)
    db.session.commit()
    return jsonify({"drive": drive.to_dict()}), 201


@app.get("/api/admin/drives/<int:drive_id>/summary")
@admin_required
def drive_summary(_admin, drive_id):
    drive = db.session.get(Drive, drive_id)
    if not drive:
        return jsonify({"error": "Drive not found."}), 404

    students = User.query.filter_by(role="student").order_by(User.name.asc()).all()
    apps = Application.query.filter_by(drive_id=drive.id).all()
    applied_ids = {a.student_id for a in apps}

    applied = [s.to_dict() for s in students if s.id in applied_ids]
    not_applied = [s.to_dict() for s in students if s.id not in applied_ids]

    return jsonify({
        "applied": applied,
        "notApplied": not_applied,
        "applications": [a.to_dict() for a in apps],
    })


@app.patch("/api/applications/<int:app_id>")
@admin_required
def update_application(_admin, app_id):
    app_row = db.session.get(Application, app_id)
    if not app_row:
        return jsonify({"error": "Application not found."}), 404

    data = request.get_json(silent=True) or {}
    if "status" in data:
        status = data["status"]
        if status not in ("Applied", "Selected", "Rejected"):
            return jsonify({"error": "Invalid status."}), 400
        app_row.status = status

    if "schedule" in data:
        app_row.schedule = (data["schedule"] or "").strip()

    db.session.commit()
    return jsonify({"application": app_row.to_dict()})


if __name__ == "__main__":
    app.run(debug=True, port=5000)
