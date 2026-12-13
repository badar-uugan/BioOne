"""B1Care: demo healthcare. Patients book, check in at a kiosk with palm / face, a doctor sees the queue and writes the record.

Data lives in the `b1care` schema (migration 0012) and is fictional. AI is used only to confirm who the patient is; nothing here
diagnoses or prescribes. Rules that matter:

- A patient reads only their own appointments, records and prescriptions.
- A doctor (demo role: any signed-in account may open a demo doctor's dashboard) reads a patient's history only while that patient
  has a live appointment with that doctor, and every read is written to `access_logs`.
- The kiosk searches only patients who have an appointment today at that clinic, shows a masked name and no medical data, and a
  successful biometric match never opens a record.
- The database refuses two live appointments for one doctor and time, or one patient and time.
"""
import time
from datetime import date, datetime, time as dtime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from .api import client_ip, event as log_event, mask_name, palm_search, session_user_id
from .config import settings
from .db import engine
from .face import face_search, verify_user_face
from .security import rate_limit

router = APIRouter(prefix="/api/b1care")
LOCAL = timezone(timedelta(hours=8))  # Ulaanbaatar, no daylight saving
LIVE = ("scheduled", "checked_in", "waiting", "in_consultation")
HORIZON_DAYS = 14
_kiosk_signer = URLSafeTimedSerializer(settings.secret_key, salt="b1care-kiosk")
KIOSK_TOKEN_SECONDS = 120


def now_local() -> datetime:
    return datetime.now(LOCAL)


def ms(column: str, alias: str) -> str:
    return f"(extract(epoch from {column}) * 1000)::bigint as {alias}"


def terminal_guard(request: Request) -> None:
    if settings.terminal_key and request.headers.get("x-terminal-key") != settings.terminal_key:
        raise HTTPException(401, "terminal_key_required")


# ---------------------------------------------------------------- catalogue and slots

def free_slots(conn, doctor_id: str, day: date) -> list[dict]:
    """Slot starts of one doctor on one local day, with whether each is already taken or already past."""
    schedule = conn.execute(text("select start_time, end_time, slot_minutes from b1care.doctor_schedules "
                                 "where doctor_id = :d and weekday = :w order by start_time"), {"d": doctor_id, "w": day.weekday()}).all()
    day_start = datetime.combine(day, dtime(0, 0), LOCAL)
    taken = {r.starts_at for r in conn.execute(text(
        "select starts_at from b1care.appointments where doctor_id = :d and starts_at >= :a and starts_at < :b and status not in ('cancelled','no_show')"),
        {"d": doctor_id, "a": day_start, "b": day_start + timedelta(days=1)})}
    now = now_local()
    out = []
    for row in schedule:
        cursor = datetime.combine(day, row.start_time, LOCAL)
        end = datetime.combine(day, row.end_time, LOCAL)
        while cursor + timedelta(minutes=row.slot_minutes) <= end:
            out.append({"startsAt": int(cursor.timestamp() * 1000), "minutes": row.slot_minutes,
                        "free": cursor > now and cursor not in taken})
            cursor += timedelta(minutes=row.slot_minutes)
    return out


@router.get("/catalogue")
def catalogue():
    with engine.connect() as conn:
        clinics = conn.execute(text("select id, name, address, image from b1care.clinics order by sort_order")).all()
        doctors = conn.execute(text("select id, clinic_id, name, specialty_en, specialty_mn, room from b1care.doctors order by sort_order")).all()
        types = conn.execute(text("select t.id, t.name_en, t.name_mn, t.minutes, t.price, l.doctor_id from b1care.visit_types t "
                                  "join b1care.doctor_visit_types l on l.type_id = t.id order by t.id")).all()
    by_type: dict[str, dict] = {}
    for t in types:
        item = by_type.setdefault(t.id, {"id": t.id, "nameEn": t.name_en, "nameMn": t.name_mn, "minutes": t.minutes, "price": t.price, "doctorIds": []})
        item["doctorIds"].append(t.doctor_id)
    return {"clinics": [{"id": c.id, "name": c.name, "address": c.address, "image": c.image} for c in clinics],
            "doctors": [{"id": d.id, "clinicId": d.clinic_id, "name": d.name, "specialtyEn": d.specialty_en, "specialtyMn": d.specialty_mn, "room": d.room} for d in doctors],
            "visitTypes": list(by_type.values()), "horizonDays": HORIZON_DAYS}


@router.get("/slots")
def slots(doctor_id: str, day: date):
    today = now_local().date()
    if day < today or day > today + timedelta(days=HORIZON_DAYS):
        raise HTTPException(422, "date_out_of_range")
    with engine.connect() as conn:
        if not conn.execute(text("select 1 from b1care.doctors where id = :d"), {"d": doctor_id}).first():
            raise HTTPException(404, "doctor_not_found")
        return {"day": day.isoformat(), "slots": free_slots(conn, doctor_id, day)}


@router.get("/availability")
def availability(doctor_id: str):
    """Which of the next days still have a free slot, so the picker can grey out the rest."""
    today = now_local().date()
    with engine.connect() as conn:
        days = []
        for i in range(HORIZON_DAYS + 1):
            day = today + timedelta(days=i)
            days.append({"day": day.isoformat(), "free": sum(1 for s in free_slots(conn, doctor_id, day) if s["free"])})
    return {"days": days}


# ---------------------------------------------------------------- appointments (patient)

APPT = ("select a.id, a.patient_id, a.doctor_id, a.clinic_id, a.type_id, a.status, a.complaint, a.queue_no, a.checkin_method, a.price, a.payment_ref, "
        + ms("a.starts_at", "starts") + ", " + ms("a.ends_at", "ends") + ", " + ms("a.checked_in_at", "checked") + ", " + ms("a.completed_at", "done") + ", "
        "d.name as doctor_name, d.specialty_en, d.specialty_mn, d.room, c.name as clinic_name, t.name_en as type_en, t.name_mn as type_mn, "
        "u.full_name as patient_name, r.id as record_id "
        "from b1care.appointments a join b1care.doctors d on d.id = a.doctor_id join b1care.clinics c on c.id = a.clinic_id "
        "join b1care.visit_types t on t.id = a.type_id join core.users u on u.id = a.patient_id "
        "left join b1care.medical_records r on r.appointment_id = a.id ")


def appt_view(r, patient: bool = True) -> dict:
    return {"id": str(r.id), "doctorId": r.doctor_id, "clinicId": r.clinic_id, "typeId": r.type_id, "status": r.status, "complaint": r.complaint,
            "queueNo": r.queue_no, "method": r.checkin_method, "price": r.price, "paymentRef": r.payment_ref,
            "startsAt": r.starts, "endsAt": r.ends, "checkedInAt": r.checked, "completedAt": r.done,
            "doctorName": r.doctor_name, "specialtyEn": r.specialty_en, "specialtyMn": r.specialty_mn, "room": r.room, "clinicName": r.clinic_name,
            "typeEn": r.type_en, "typeMn": r.type_mn, "recordId": str(r.record_id) if r.record_id else None,
            "patient": r.patient_name if patient else mask_name(r.patient_name)}


class BookBody(BaseModel):
    doctor_id: str
    type_id: str
    starts_at: int = Field(description="slot start, ms since epoch")
    complaint: str = Field("", max_length=500)
    consent: bool = Field(False, description="the patient agrees to use palm / face at the clinic kiosk")


@router.post("/appointments")
def book(body: BookBody, request: Request):
    user_id = session_user_id(request)
    rate_limit("care-book:" + user_id, 20)
    start = datetime.fromtimestamp(body.starts_at / 1000, LOCAL)
    with engine.begin() as conn:
        doctor = conn.execute(text("select id, clinic_id from b1care.doctors where id = :d"), {"d": body.doctor_id}).first()
        if not doctor:
            raise HTTPException(404, "doctor_not_found")
        offered = conn.execute(text("select 1 from b1care.doctor_visit_types where doctor_id = :d and type_id = :t"), {"d": body.doctor_id, "t": body.type_id}).first()
        if not offered:
            raise HTTPException(422, "visit_type_not_offered")
        slot = next((s for s in free_slots(conn, body.doctor_id, start.date()) if s["startsAt"] == body.starts_at), None)
        if slot is None:
            raise HTTPException(422, "not_a_slot")
        if start <= now_local():
            raise HTTPException(422, "slot_in_past")
        if start.date() > now_local().date() + timedelta(days=HORIZON_DAYS):
            raise HTTPException(422, "date_out_of_range")
        price = conn.execute(text("select price from b1care.visit_types where id = :t"), {"t": body.type_id}).scalar_one()
        conn.execute(text("insert into b1care.patient_profiles (user_id) values (:u) on conflict do nothing"), {"u": user_id})
        if body.consent:
            conn.execute(text("update b1care.patient_profiles set checkin_consent = true, consent_at = coalesce(consent_at, now()), updated_at = now() where user_id = :u"), {"u": user_id})
        try:
            created = conn.execute(text(
                "insert into b1care.appointments (patient_id, doctor_id, clinic_id, type_id, starts_at, ends_at, complaint, price) "
                "values (:u, :d, :c, :t, :s, :e, :m, :p) returning id"),
                {"u": user_id, "d": body.doctor_id, "c": doctor.clinic_id, "t": body.type_id, "s": start,
                 "e": start + timedelta(minutes=slot["minutes"]), "m": body.complaint.strip(), "p": price}).scalar_one()
        except IntegrityError as exc:
            # The unique indexes decide, so two people clicking the same slot at once can never both win.
            raise HTTPException(409, "patient_busy" if "appointments_patient_slot" in str(exc) else "slot_taken") from exc
        row = conn.execute(text(APPT + "where a.id = :i"), {"i": created}).one()
        log_event(conn, user_id, "care_booking", "success", {"appointment": str(created)})
    return {"appointment": appt_view(row)}


@router.get("/appointments")
def my_appointments(request: Request):
    user_id = session_user_id(request)
    with engine.connect() as conn:
        rows = conn.execute(text(APPT + "where a.patient_id = :u order by a.starts_at desc limit 200"), {"u": user_id}).all()
    return {"appointments": [appt_view(r) for r in rows]}


@router.post("/appointments/{appointment_id}/cancel")
def cancel(appointment_id: str, request: Request):
    user_id = session_user_id(request)
    with engine.begin() as conn:
        row = conn.execute(text("select status from b1care.appointments where id = :i and patient_id = :u for update"), {"i": appointment_id, "u": user_id}).first()
        if not row:
            raise HTTPException(404, "appointment_not_found")
        if row.status != "scheduled":
            raise HTTPException(409, "cannot_cancel")
        conn.execute(text("update b1care.appointments set status = 'cancelled', cancelled_at = now() where id = :i"), {"i": appointment_id})
    return {"status": "cancelled"}


# ---------------------------------------------------------------- patient profile and records

class ProfileBody(BaseModel):
    blood_type: str | None = Field(None, max_length=8)
    allergies: str | None = Field(None, max_length=300)
    emergency_name: str | None = Field(None, max_length=120)
    emergency_phone: str | None = Field(None, max_length=40)
    birth_date: date | None = None
    checkin_consent: bool | None = None


def profile_view(r) -> dict:
    if r is None:
        return {"bloodType": None, "allergies": None, "emergencyName": None, "emergencyPhone": None, "birthDate": None, "checkinConsent": False, "sex": None}
    return {"bloodType": r.blood_type, "allergies": r.allergies, "emergencyName": r.emergency_name, "emergencyPhone": r.emergency_phone,
            "birthDate": r.birth_date.isoformat() if r.birth_date else None, "checkinConsent": r.checkin_consent,
            "sex": getattr(r, "sex", None)}


@router.get("/me")
def me(request: Request):
    user_id = session_user_id(request)
    with engine.connect() as conn:
        profile = conn.execute(text("select * from b1care.patient_profiles where user_id = :u"), {"u": user_id}).first()
        user = conn.execute(text("select full_name from core.users where id = :u"), {"u": user_id}).one()
        ready = conn.execute(text(
            "select (select count(*) from core.biometric_templates where user_id = :u and state = 'active' and modality = 'palm') > 0 as palm, "
            "(select count(*) from core.biometric_templates where user_id = :u and state = 'active' and modality = 'face') > 0 as face, "
            "exists (select 1 from core.user_services where user_id = :u and service_id = 'b1pay' and status = 'active') as member"), {"u": user_id}).one()
    return {"name": user.full_name, "profile": profile_view(profile),
            "biometrics": {"palm": ready.palm, "face": ready.face, "member": ready.member}}


@router.put("/profile")
def save_profile(body: ProfileBody, request: Request):
    user_id = session_user_id(request)
    values = body.model_dump(exclude_unset=True)
    clean = {k: (v.strip() or None) if isinstance(v, str) else v for k, v in values.items()}
    with engine.begin() as conn:
        conn.execute(text("insert into b1care.patient_profiles (user_id) values (:u) on conflict do nothing"), {"u": user_id})
        for key, value in clean.items():
            if key == "checkin_consent":
                conn.execute(text("update b1care.patient_profiles set checkin_consent = :v, consent_at = case when :v then coalesce(consent_at, now()) else null end where user_id = :u"), {"v": bool(value), "u": user_id})
            else:
                conn.execute(text(f"update b1care.patient_profiles set {key} = :v where user_id = :u"), {"v": value, "u": user_id})
        conn.execute(text("update b1care.patient_profiles set updated_at = now() where user_id = :u"), {"u": user_id})
        row = conn.execute(text("select * from b1care.patient_profiles where user_id = :u"), {"u": user_id}).first()
    return {"profile": profile_view(row)}


RECORD = ("select r.id, r.appointment_id, r.patient_id, r.doctor_id, r.complaint, r.diagnosis, r.notes, r.followup, " + ms("r.created_at", "created") + ", "
          "d.name as doctor_name, d.specialty_en, d.specialty_mn, c.name as clinic_name, " + ms("a.starts_at", "visit") + ", t.name_en as type_en, t.name_mn as type_mn "
          "from b1care.medical_records r join b1care.doctors d on d.id = r.doctor_id join b1care.clinics c on c.id = r.clinic_id "
          "join b1care.appointments a on a.id = r.appointment_id join b1care.visit_types t on t.id = a.type_id ")


def prescriptions_of(conn, record_ids: list) -> dict:
    out: dict[str, list] = {}
    if not record_ids:
        return out
    for p in conn.execute(text("select id, record_id, medication, dosage, instructions from b1care.prescriptions where record_id = any(cast(:ids as uuid[])) order by medication"),
                          {"ids": [str(i) for i in record_ids]}):
        out.setdefault(str(p.record_id), []).append({"id": str(p.id), "medication": p.medication, "dosage": p.dosage, "instructions": p.instructions})
    return out


def record_view(r, drugs: dict) -> dict:
    return {"id": str(r.id), "appointmentId": str(r.appointment_id), "hospital": r.clinic_name, "doctor": r.doctor_name, "specialtyEn": r.specialty_en,
            "specialtyMn": r.specialty_mn, "visitAt": r.visit, "createdAt": r.created, "typeEn": r.type_en, "typeMn": r.type_mn,
            "complaint": r.complaint, "diagnosis": r.diagnosis, "notes": r.notes, "followup": r.followup, "prescriptions": drugs.get(str(r.id), [])}


def log_access(conn, actor: str, role: str, action: str, patient: str, record: str | None = None) -> None:
    conn.execute(text("insert into b1care.access_logs (actor_id, role, action, patient_id, record_id) values (:a, :r, :x, :p, :rec)"),
                 {"a": actor, "r": role, "x": action, "p": patient, "rec": record})


@router.get("/records")
def my_records(request: Request):
    user_id = session_user_id(request)
    with engine.begin() as conn:
        rows = conn.execute(text(RECORD + "where r.patient_id = :u order by a.starts_at desc"), {"u": user_id}).all()
        drugs = prescriptions_of(conn, [r.id for r in rows])
        log_access(conn, user_id, "patient", "list_records", user_id)
    return {"records": [record_view(r, drugs) for r in rows]}


@router.get("/records/{record_id}")
def my_record(record_id: str, request: Request):
    user_id = session_user_id(request)
    with engine.begin() as conn:
        row = conn.execute(text(RECORD + "where r.id = :i and r.patient_id = :u"), {"i": record_id, "u": user_id}).first()
        if not row:
            raise HTTPException(404, "record_not_found")  # someone else's record looks the same as no record
        log_access(conn, user_id, "patient", "read_record", user_id, record_id)
        drugs = prescriptions_of(conn, [row.id])
    return {"record": record_view(row, drugs)}


# ---------------------------------------------------------------- doctors

@router.get("/doctors")
def doctors_today():
    """Public demo list: each doctor with today's counts (numbers only, no names)."""
    today = now_local().date()
    start = datetime.combine(today, dtime(0, 0), LOCAL)
    with engine.connect() as conn:
        rows = conn.execute(text(
            "select d.id, d.name, d.specialty_en, d.specialty_mn, d.room, "
            "count(a.id) filter (where a.status <> 'cancelled') as total, "
            "count(a.id) filter (where a.status in ('checked_in','waiting')) as waiting "
            "from b1care.doctors d left join b1care.appointments a on a.doctor_id = d.id and a.starts_at >= :a and a.starts_at < :b "
            "group by d.id order by d.sort_order"), {"a": start, "b": start + timedelta(days=1)}).all()
    return {"doctors": [{"id": r.id, "name": r.name, "specialtyEn": r.specialty_en, "specialtyMn": r.specialty_mn, "room": r.room,
                         "today": r.total, "waiting": r.waiting} for r in rows]}


def doctor_row(conn, doctor_id: str):
    row = conn.execute(text("select id, clinic_id, name, specialty_en, specialty_mn, room from b1care.doctors where id = :d"), {"d": doctor_id}).first()
    if not row:
        raise HTTPException(404, "doctor_not_found")
    return row


@router.get("/doctor/{doctor_id}/dashboard")
def doctor_dashboard(doctor_id: str, request: Request):
    """Demo role: any signed-in account may open a demo doctor's day. The doctor sees patients who booked with them, nobody else."""
    session_user_id(request)
    today = now_local().date()
    start = datetime.combine(today, dtime(0, 0), LOCAL)
    with engine.connect() as conn:
        doctor = doctor_row(conn, doctor_id)
        rows = conn.execute(text(APPT + "where a.doctor_id = :d and a.starts_at >= :a and a.starts_at < :b order by a.starts_at"),
                            {"d": doctor_id, "a": start, "b": start + timedelta(days=1)}).all()
        activity = conn.execute(text(
            "select l.id, " + ms("l.at", "at") + ", l.method, l.decision, l.reason, u.full_name from b1care.checkin_logs l "
            "left join core.users u on u.id = l.patient_id left join b1care.appointments a on a.id = l.appointment_id "
            "where a.doctor_id = :d and l.at >= :a order by l.at desc limit 12"), {"d": doctor_id, "a": start}).all()
    items = [appt_view(r) for r in rows]
    return {"doctor": {"id": doctor.id, "name": doctor.name, "specialtyEn": doctor.specialty_en, "specialtyMn": doctor.specialty_mn, "room": doctor.room},
            "appointments": items,
            "activity": [{"id": a.id, "at": a.at, "method": a.method, "decision": a.decision, "reason": a.reason, "patient": a.full_name} for a in activity],
            "now": int(time.time() * 1000)}


def owned_appointment(conn, doctor_id: str, appointment_id: str, lock: bool = False):
    row = conn.execute(text(APPT + "where a.id = :i and a.doctor_id = :d" + (" for update of a" if lock else "")), {"i": appointment_id, "d": doctor_id}).first()
    if not row:
        raise HTTPException(404, "appointment_not_found")
    return row


@router.post("/doctor/{doctor_id}/appointments/{appointment_id}/start")
def start_consultation(doctor_id: str, appointment_id: str, request: Request):
    user_id = session_user_id(request)
    with engine.begin() as conn:
        doctor_row(conn, doctor_id)
        row = owned_appointment(conn, doctor_id, appointment_id, lock=True)
        if row.status not in ("checked_in", "waiting"):
            raise HTTPException(409, "not_waiting")
        busy = conn.execute(text("select 1 from b1care.appointments where doctor_id = :d and status = 'in_consultation' and id <> :i"), {"d": doctor_id, "i": appointment_id}).first()
        if busy:
            raise HTTPException(409, "doctor_busy")
        conn.execute(text("update b1care.appointments set status = 'in_consultation', started_at = now() where id = :i"), {"i": appointment_id})
        log_access(conn, user_id, "doctor", "start_consultation", str(row.patient_id))
    return {"status": "in_consultation"}


@router.get("/doctor/{doctor_id}/appointments/{appointment_id}")
def consultation(doctor_id: str, appointment_id: str, request: Request):
    """Patient overview for a live appointment: the optional health profile and earlier records from this clinic. Logged."""
    user_id = session_user_id(request)
    with engine.begin() as conn:
        doctor_row(conn, doctor_id)
        row = owned_appointment(conn, doctor_id, appointment_id)
        if row.status in ("cancelled", "no_show"):
            raise HTTPException(409, "appointment_not_active")
        patient = str(row.patient_id)
        profile = conn.execute(text("select * from b1care.patient_profiles where user_id = :u"), {"u": patient}).first()
        history = conn.execute(text(RECORD + "where r.patient_id = :u and r.clinic_id = :c and r.appointment_id <> :i order by a.starts_at desc limit 20"),
                               {"u": patient, "c": row.clinic_id, "i": appointment_id}).all()
        drugs = prescriptions_of(conn, [h.id for h in history])
        mine = conn.execute(text(RECORD + "where r.appointment_id = :i"), {"i": appointment_id}).first()
        log_access(conn, user_id, "doctor", "open_consultation", patient)
    return {"appointment": appt_view(row), "profile": profile_view(profile), "history": [record_view(h, drugs) for h in history],
            "record": record_view(mine, prescriptions_of(conn, [mine.id])) if mine else None}


class DrugBody(BaseModel):
    medication: str = Field(min_length=1, max_length=120)
    dosage: str = Field("", max_length=120)
    instructions: str = Field("", max_length=300)


class CompleteBody(BaseModel):
    complaint: str = Field("", max_length=1000)
    diagnosis: str = Field("", max_length=1000)
    notes: str = Field("", max_length=4000)
    followup: str = Field("", max_length=300)
    prescriptions: list[DrugBody] = Field(default_factory=list, max_length=10)


@router.post("/doctor/{doctor_id}/appointments/{appointment_id}/complete")
def complete_consultation(doctor_id: str, appointment_id: str, body: CompleteBody, request: Request):
    """Write the record (typed by the doctor, never generated) and finish the visit in one transaction."""
    user_id = session_user_id(request)
    with engine.begin() as conn:
        doctor_row(conn, doctor_id)
        row = owned_appointment(conn, doctor_id, appointment_id, lock=True)
        if row.status != "in_consultation":
            raise HTTPException(409, "not_in_consultation")
        if not body.diagnosis.strip():
            raise HTTPException(422, "diagnosis_required")
        record_id = conn.execute(text(
            "insert into b1care.medical_records (appointment_id, patient_id, doctor_id, clinic_id, complaint, diagnosis, notes, followup) "
            "values (:a, :p, :d, :c, :m, :g, :n, :f) returning id"),
            {"a": appointment_id, "p": row.patient_id, "d": doctor_id, "c": row.clinic_id, "m": body.complaint.strip() or row.complaint,
             "g": body.diagnosis.strip(), "n": body.notes.strip(), "f": body.followup.strip()}).scalar_one()
        for drug in body.prescriptions:
            conn.execute(text("insert into b1care.prescriptions (record_id, medication, dosage, instructions) values (:r, :m, :d, :i)"),
                         {"r": record_id, "m": drug.medication.strip(), "d": drug.dosage.strip(), "i": drug.instructions.strip()})
        conn.execute(text("insert into b1care.record_audit (record_id, actor_id, action, detail) values (:r, :a, 'create', cast(:d as jsonb))"),
                     {"r": record_id, "a": user_id, "d": '{"prescriptions": %d}' % len(body.prescriptions)})
        conn.execute(text("update b1care.appointments set status = 'completed', completed_at = now() where id = :i"), {"i": appointment_id})
        log_access(conn, user_id, "doctor", "write_record", str(row.patient_id), str(record_id))
    return {"status": "completed", "recordId": str(record_id)}


@router.post("/doctor/{doctor_id}/appointments/{appointment_id}/no-show")
def no_show(doctor_id: str, appointment_id: str, request: Request):
    session_user_id(request)
    with engine.begin() as conn:
        doctor_row(conn, doctor_id)
        row = owned_appointment(conn, doctor_id, appointment_id, lock=True)
        if row.status not in ("scheduled",):
            raise HTTPException(409, "cannot_mark")
        conn.execute(text("update b1care.appointments set status = 'no_show' where id = :i"), {"i": appointment_id})
    return {"status": "no_show"}


# ---------------------------------------------------------------- kiosk (clinic operator)

Modality = Literal["palm", "face"]


class IdentifyBody(BaseModel):
    clinic_id: str
    modality: Modality
    samples: list[str] = Field(min_length=1, max_length=3)


class CheckinBody(BaseModel):
    token: str
    sample: str | None = None
    appointment_id: str | None = None


class ManualBody(BaseModel):
    clinic_id: str
    appointment_id: str


def today_range():
    start = datetime.combine(now_local().date(), dtime(0, 0), LOCAL)
    return start, start + timedelta(days=1)


def log_checkin(conn, clinic_id: str, method: str, decision: str, reason: str | None, user_id=None, appointment_id=None, latency=0) -> None:
    conn.execute(text("insert into b1care.checkin_logs (clinic_id, appointment_id, patient_id, method, decision, reason, latency_ms) "
                      "values (:c, :a, :u, :m, :d, :r, :l)"), {"c": clinic_id, "a": appointment_id, "u": user_id, "m": method, "d": decision, "r": reason, "l": latency})


def kiosk_view(row) -> dict:
    """What a kiosk may show: a masked name, the time, the doctor and the room. Never a diagnosis or a history."""
    return {"id": str(row.id), "name": mask_name(row.patient_name), "startsAt": row.starts, "doctorName": row.doctor_name, "room": row.room,
            "typeEn": row.type_en, "typeMn": row.type_mn, "status": row.status, "queueNo": row.queue_no}


@router.post("/kiosk/identify")
def kiosk_identify(body: IdentifyBody, request: Request):
    """Palm (or face) 1:N over patients who have an appointment today at this clinic and agreed to biometric check-in.
    A palm match still needs a face 1:1 check at the next step; a face match is itself that check."""
    terminal_guard(request)
    rate_limit("care-kiosk:" + client_ip(request), 30)
    started = time.perf_counter()
    start, end = today_range()
    with engine.connect() as conn:
        if not conn.execute(text("select 1 from b1care.clinics where id = :c"), {"c": body.clinic_id}).first():
            raise HTTPException(404, "clinic_not_found")
        pool = [str(r.patient_id) for r in conn.execute(text(
            "select distinct a.patient_id from b1care.appointments a join b1care.patient_profiles p on p.user_id = a.patient_id and p.checkin_consent "
            "where a.clinic_id = :c and a.starts_at >= :a and a.starts_at < :b limit 500"), {"c": body.clinic_id, "a": start, "b": end})]
    user_id, gallery = None, 0
    if pool:
        found = (palm_search if body.modality == "palm" else face_search)(body.samples, "b1pay", pool)
        gallery = found["gallery_size"]
        if found["matched"]:
            user_id = str(found["best"][1].user_id)
    latency = int((time.perf_counter() - started) * 1000)
    if not user_id:
        with engine.begin() as conn:
            log_checkin(conn, body.clinic_id, body.modality, "denied", "unknown", latency=latency)
        return {"state": "unknown", "gallery": gallery, "pool": len(pool)}
    token = _kiosk_signer.dumps({"u": user_id, "c": body.clinic_id, "v": body.modality == "face", "m": body.modality})
    with engine.connect() as conn:
        name = conn.execute(text("select full_name from core.users where id = :u"), {"u": user_id}).scalar_one()
    return {"state": "matched", "name": mask_name(name), "needsFace": body.modality == "palm", "token": token, "gallery": gallery, "pool": len(pool), "latency": latency}


@router.post("/kiosk/checkin")
def kiosk_checkin(body: CheckinBody, request: Request):
    terminal_guard(request)
    rate_limit("care-kiosk-checkin:" + client_ip(request), 30)
    try:
        data = _kiosk_signer.loads(body.token, max_age=KIOSK_TOKEN_SECONDS)
    except SignatureExpired as exc:
        raise HTTPException(410, "token_expired") from exc
    except BadSignature as exc:
        raise HTTPException(400, "token_invalid") from exc
    user_id, clinic_id, method = data["u"], data["c"], data["m"]
    started = time.perf_counter()
    if not data["v"]:
        if not body.sample:
            raise HTTPException(422, "face_required")
        try:
            ok, _ = verify_user_face(user_id, body.sample)
        except HTTPException as exc:
            if exc.status_code == 409:  # no face template: cannot verify
                with engine.begin() as conn:
                    log_checkin(conn, clinic_id, method, "denied", "verification_failed", user_id)
                return {"state": "verification_failed"}
            raise
        if not ok:
            with engine.begin() as conn:
                log_checkin(conn, clinic_id, method, "denied", "verification_failed", user_id)
            return {"state": "verification_failed"}
    return finish_checkin(user_id, clinic_id, method, body.appointment_id, started)


def finish_checkin(user_id: str, clinic_id: str, method: str, appointment_id: str | None, started: float) -> dict:
    start, end = today_range()
    with engine.begin() as conn:
        rows = conn.execute(text(APPT + "where a.patient_id = :u and a.starts_at >= :a and a.starts_at < :b order by a.starts_at for update of a"),
                            {"u": user_id, "a": start, "b": end}).all()
        latency = int((time.perf_counter() - started) * 1000)
        if appointment_id:
            chosen = next((r for r in rows if str(r.id) == appointment_id), None)
            if chosen is None:
                log_checkin(conn, clinic_id, method, "denied", "no_appointment", user_id, latency=latency)
                return {"state": "no_appointment"}
            if chosen.clinic_id != clinic_id:
                log_checkin(conn, clinic_id, method, "denied", "wrong_clinic", user_id, str(chosen.id), latency)
                return {"state": "wrong_clinic"}
            candidates = [chosen]
        else:
            candidates = [r for r in rows if r.clinic_id == clinic_id]
            if not candidates and rows:
                log_checkin(conn, clinic_id, method, "denied", "wrong_clinic", user_id, latency=latency)
                return {"state": "wrong_clinic"}
        valid = [r for r in candidates if r.status == "scheduled"]
        if not valid:
            already = next((r for r in candidates if r.status in ("checked_in", "waiting", "in_consultation", "completed")), None)
            if already:
                log_checkin(conn, clinic_id, method, "denied", "already_checked_in", user_id, str(already.id), latency)
                return {"state": "already_checked_in", "appointment": kiosk_view(already)}
            log_checkin(conn, clinic_id, method, "denied", "no_appointment", user_id, latency=latency)
            return {"state": "no_appointment"}
        if len(valid) > 1:
            # The patient is verified by now; hand back a token that says so, so the choice does not need a second face check.
            again = _kiosk_signer.dumps({"u": user_id, "c": clinic_id, "v": True, "m": method})
            return {"state": "choose", "appointments": [kiosk_view(r) for r in valid], "token": again}
        row = valid[0]
        queue = conn.execute(text("select coalesce(max(queue_no), 0) + 1 from b1care.appointments where clinic_id = :c and starts_at >= :a and starts_at < :b"),
                             {"c": clinic_id, "a": start, "b": end}).scalar_one()
        conn.execute(text("update b1care.appointments set status = 'checked_in', checked_in_at = now(), queue_no = :q, checkin_method = :m where id = :i"),
                     {"q": queue, "m": method, "i": row.id})
        log_checkin(conn, clinic_id, method, "granted", None, user_id, str(row.id), latency)
        log_event(conn, user_id, "care_checkin", "success", {"appointment": str(row.id)})
        done = conn.execute(text(APPT + "where a.id = :i"), {"i": row.id}).one()
    return {"state": "success", "appointment": kiosk_view(done)}


@router.get("/kiosk/{clinic_id}/today")
def kiosk_today(clinic_id: str, request: Request):
    """Reception fallback list: today's appointments at this clinic with masked names. Signed-in accounts only."""
    session_user_id(request)
    start, end = today_range()
    with engine.connect() as conn:
        rows = conn.execute(text(APPT + "where a.clinic_id = :c and a.starts_at >= :a and a.starts_at < :b and a.status <> 'cancelled' order by a.starts_at"),
                            {"c": clinic_id, "a": start, "b": end}).all()
    return {"appointments": [kiosk_view(r) for r in rows]}


@router.post("/kiosk/manual")
def kiosk_manual(body: ManualBody, request: Request):
    """Reception checks the visitor's ID and picks the appointment. Same rules as the kiosk, logged as `manual`."""
    session_user_id(request)
    with engine.connect() as conn:
        row = conn.execute(text("select patient_id from b1care.appointments where id = :i"), {"i": body.appointment_id}).first()
    if not row:
        raise HTTPException(404, "appointment_not_found")
    return finish_checkin(str(row.patient_id), body.clinic_id, "manual", body.appointment_id, time.perf_counter())
