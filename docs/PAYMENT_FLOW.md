# B1Pay payment flow

The terminal picks a merchant and an amount. Palm 1:N identifies the customer among eligible B1Pay members, face 1:1 verifies that same person, an extra PIN is asked when the backend says so, then the demo wallet is debited. Money is fictional. No liveness detection is claimed.

```mermaid
sequenceDiagram
  participant M as POS (merchant)
  participant API as FastAPI
  participant DB as Postgres
  M->>API: GET /api/payments/config (pin_threshold, merchants)
  M->>API: POST /api/payments (amount, merchant_id, terminal key)
  API->>DB: payment_sessions (status=created, merchant snapshot, expires_at)
  M->>API: POST /{id}/palm (ROIs)
  API->>DB: eligible gallery (b1pay members, palm consent)
  API-->>M: matched user (full name) or failure reason
  M->>API: POST /{id}/face (JPEG frame)
  API-->>M: 1:1 verify against the palm-matched user, plus pin_required
  opt pin_required
    M->>API: POST /{id}/confirm (pin)
  end
  M->>API: POST /{id}/confirm (Idempotency-Key)
  API->>DB: SELECT ... FOR UPDATE wallet, debit, insert transaction
  API-->>M: success + receipt, or insufficient_balance
```

Below the threshold the terminal calls confirm by itself right after the face step: no button, no PIN. The browser never decides this; it follows `session.pin_required` from the server.

## State machine

`created -> palm_identified -> verified -> paid`, with `failed`, `expired` (TTL 120 s) and `cancelled` as terminal states. Each biometric step allows at most 5 attempts.

Authorization rule: `palm_ok AND face_ok AND (PIN ok when required) AND session open AND biometric payment enabled AND balance >= amount`. The amount and merchant are fixed when the session is created and cannot change afterwards. A face or palm match alone never debits.

## PIN, lockout and limits (`backend/app/config.py`)

| Setting | Default | Meaning |
| --- | --- | --- |
| `pin_threshold` | 100 000 ₮ | Amounts at or above need palm + face + PIN. Single source of truth. |
| `max_pin_attempts` | 3 | Wrong PINs before the transaction is cancelled. |
| `pin_lock_seconds` | 300 | How long PIN retries stay locked after that. |
| `pin_cumulative_window_seconds` | 3600 | Window in which recent no-PIN payments add up. |

- The PIN is 4 digits, stored as an Argon2id hash in `b1pay.payment_security`. The guess counter and lock live on the customer, not on the session, so a new session does not reset them. A correct PIN clears earlier wrong guesses.
- Splitting a large purchase into small ones does not avoid the PIN: when the customer's recent no-PIN payments plus the new amount reach the threshold, `pin_required` becomes true. About a dozen small payments within an hour can trigger a PIN prompt. A payment made with the PIN starts the count again. Set `PIN_CUMULATIVE_WINDOW_SECONDS=0` to switch the rule off.
- A customer can pause biometric payment (password required). It is checked at the palm step and again at confirm.

## Safety properties (covered by `backend/tests/test_payments.py`)

- Debit runs under a row lock; `wallets.balance` has a `>= 0` check, so concurrent confirms cannot overdraw.
- `Idempotency-Key` plus a unique index on `transactions.session_id`: a repeated or concurrent confirm yields one debit.
- Failed, cancelled and expired sessions never debit.
- Only users with a B1Pay membership and palm consent are in the search gallery; B1Attend-only users are never matched. An ambiguous palm match (two eligible users too close) is rejected, never guessed.
- POS endpoints require the terminal key header; wallet endpoints require the user session cookie and only return the caller's own data.

## Data model (migrations 0002, 0003, 0008)

- `b1pay.merchants(id, slug, name, category, logo_url, sort_order, is_active)`: six fictional demo merchants.
- `b1pay.wallets(id, user_id, balance bigint >= 0, currency, updated_at)`.
- `b1pay.payment_security(user_id, pin_hash, biometric_payment_enabled, failed_pin_attempts, locked_until)`.
- `b1pay.payment_sessions(id, user_id, amount, status, palm_ok, face_ok, attempts, expires_at, merchant_id, merchant_category)`.
- `b1pay.transactions(id, user_id, wallet_id, session_id unique, amount signed, transaction_type, merchant_id, merchant_name, merchant_category, authentication_method, palm_verified, face_verified, pin_verified, status, completed_at)`. The merchant name and category are copied in so history keeps them.

Deleting a user cascades their transactions and nulls `payment_sessions.user_id`. RLS is enabled on the new tables with no policy: the API connects as the table owner, any other role sees nothing.

## Customer dashboard APIs

`GET /api/wallet`, `GET /api/wallet/transactions` (type, q, date range, paging), `GET /api/wallet/transactions/{id}`, `GET /api/wallet/finance`, `GET /api/wallet/security`, `POST /api/wallet/topup`, `POST /api/wallet/pin`, `POST /api/wallet/biometric-payment`. Scores and embeddings are never returned to the user.

## Consent and privacy

Only vectors (palm 4356 floats, face 128 floats) are stored in Postgres, never raw images; frames are decoded in memory. Enrollment requires explicit per-service consent; revoking consent removes the user from the eligible gallery immediately. Vectors are not anonymous and cannot be reset like a password. No raw biometric data belongs in Git.
