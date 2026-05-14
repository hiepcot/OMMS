# Audit Standard

All business writes must create an audit entry through `src/core/audit`.

## Required Fields

| Field | Meaning |
|---|---|
| `user_id` | Actor account id. |
| `action` | Standard action from `AUDIT_ACTIONS`. |
| `entity_type` | Standard entity from `AUDIT_ENTITY_TYPES`. |
| `entity_id` | Primary id of the changed entity. |
| `factory_id` | Factory scope for the action. |
| `old_values` | JSON snapshot of important values before change. |
| `new_values` | JSON snapshot of important values after change. |
| `ip_address` | Request IP when available. |
| `created_at` | Database timestamp. |

## Standard Actions

- `CREATE`
- `UPDATE`
- `DELETE`
- `APPROVE`
- `REJECT`
- `ASSIGN`
- `UNASSIGN`
- `RECEIVE`
- `ISSUE`
- `TRANSFER`
- `ADJUST`
- `LOGIN`
- `LOGOUT`
- `SYNC`

## Coverage Rule

The following business actions must call audit:

- create/update/delete master records
- approve/reject/forward/resolve requests
- assign/unassign/check-in/check-out assets
- receive/issue/transfer/adjust stock
- assign/revoke licenses
- complete onboarding/offboarding
- change settings, email config, auth config, or factory config

If a write touches multiple tables in one transaction, write audit inside the same transaction.
