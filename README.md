# Smart Placement Cell

A full-stack campus placement management portal built with **HTML5**, **CSS3**, **Vanilla JavaScript**, **Python (Flask)**, **Flask-SQLAlchemy**, **SQLite**, and **Werkzeug**. The application supports separate Student and Admin workflows, session-based authentication, CGPA-based eligibility filtering, drive applications, and interview/test scheduling.

## Key Features

### Authentication & Role Management
- Separate sign-in flows for **Students** and **Admins / T&P** using session cookies and role-based access checks.
- Account registration for students (including branch and CGPA details) and secure password hashing with Werkzeug.
- Session restoration on page load (`/api/me`) and clean logout support.

### Student Portal
- View active placement drives with company details, roles, CTC, and minimum CGPA requirements.
- Automatic eligibility checks so students only apply to drives matching their CGPA.
- Duplicate-application protection and a live **My Updates** table showing application status and scheduled tests or interviews.

### Admin / T&P Portal
- Create and publish new job drives with company name, role, CTC, and minimum CGPA.
- Inspect **Applied vs. Not Applied** summaries per drive.
- Review applications, update status (`Applied`, `Selected`, `Rejected`), and add test or interview schedules.

## Tech Stack
- **Frontend:** HTML5, CSS3, Vanilla JavaScript (`fetch()` with session credentials)
- **Backend:** Python, Flask, Flask-SQLAlchemy, Werkzeug
- **Database:** SQLite (`placement.db`, generated locally at runtime and excluded from version control)

## Project Structure
```text
smart-placement-cell/
├── backend/
│   ├── app.py
│   ├── models.py
│   └── requirements.txt
├── frontend/
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   ├── bg3.jpg
│   └── img.jpg
└── README.md
