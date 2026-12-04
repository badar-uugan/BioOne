# B1Pay payment flow

Palm 1:N identifies the customer among eligible B1Pay members, face 1:1 verifies that same person, the customer confirms, then the demo wallet is debited. Money is fictional.

```mermaid
sequenceDiagram
  participant M as POS (merchant)
  participant API as FastAPI
  participant DB as Postgres
  M->>API: POST /api/payments (amount, terminal key)
  API->>DB: payment_sessions (status=created, expires_at)
  M->>API: POST /{id}/palm (ROIs)
  API->>DB: eligible gallery (b1pay members, palm consent)
  API-->>M: matched user (masked name) or failure reason
  M->>API: POST /{id}/face (JPEG frame)
  API-->>M: 1:1 verify against the palm-matched user
  M->>API: POST /{id}/confirm (Idempotency-Key)
  API->>DB: SELECT ... FOR UPDATE wallet, debit, insert transaction
  API-->>M: success + receipt, or insufficient_balance
```

## State machine

`created -> palm_ok -> face_ok -> paid`, with `failed`, `expired` (TTL 120 s) and `cancelled` as terminal states. Each biometric step allows at most 5 attempts.

Authorization rule: `palm_ok AND face_ok AND confirmed AND session open AND balance >= amount`. A face or palm match alone never debits.

## Safety properties (covered by `backend/tests/test_payments.py`)

- Debit runs under a row lock; `wallets.balance` has a `>= 0` check, so concurrent confirms cannot overdraw.
- `Idempotency-Key` plus a unique index on `transactions.session_id`: a repeated or concurrent confirm yields one debit.
- Only users with a B1Pay membership and palm consent are in the search gallery; B1Attend-only users are never matched.
- POS endpoints require the terminal key header; wallet endpoints require the user session cookie.

## Data model (migration 0002/0003)

`b1pay.wallets(user_id, balance bigint >= 0)`, `b1pay.payment_sessions(id, user_id, amount, status, palm_ok, face_ok, attempts, expires_at)`, `b1pay.transactions(id, user_id, session_id unique, amount signed, kind)`. Deleting a user cascades their transactions and nulls `payment_sessions.user_id`.

## Consent and privacy

Only vectors (palm 4356 floats, face 128 floats) are stored in Postgres, never raw images; frames are decoded in memory. Enrollment requires explicit per-service consent; revoking consent removes the user from the eligible gallery immediately. Vectors are not anonymous and cannot be reset like a password. No raw biometric data belongs in Git.
