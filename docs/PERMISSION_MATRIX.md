# Permission Matrix

This matrix defines the Phase 1 RBAC baseline. Route-specific checks may be stricter, but new backend code should use `src/core/rbac` helpers instead of inline role checks.

## Roles

| Role | Meaning |
|---|---|
| `SuperAdmin` | Platform administrator. Can access all factories and aggregate mode. |
| `Admin` | Factory administrator. Can manage data inside their assigned factory. |
| `SuperUser` | Department or operational power user. Can operate assigned workflows inside their factory. |
| `User` | Standard login account. Can view or request their own records. |
| `Employee` | Employee-facing account, if enabled. Similar to requester-level access. |
| `Viewer` | Read-only account, reserved for future reporting use. |

## Access Rules

| Area | SuperAdmin | Admin | SuperUser | User | Employee | Viewer |
|---|---:|---:|---:|---:|---:|---:|
| Factory aggregate view | Yes | No | No | No | No | No |
| Factory-scoped dashboard | Yes | Yes | Yes | Own scope | Own scope | Read |
| Users | Yes | Factory | No | Self | Self | No |
| Settings | Yes | Limited | No | No | No | No |
| Assets | Yes | Factory | Factory operate | Assigned only | Assigned only | Read |
| Asset assign/check-in/out | Yes | Yes | Yes | No | No | No |
| Requests | Yes | Factory | Department queue | Own | Own | Read |
| Request approve/reject | Yes | Yes | Department queue | No | No | No |
| Work orders | Yes | Factory | Operate | No | No | Read |
| Incidents | Yes | Factory | Operate | Submit/view own | Submit/view own | Read |
| Stock transactions | Yes | Yes | Yes | No | No | Read |
| License compliance | Yes | Factory | Read | Own assignments | Own assignments | Read |
| Reports | Yes | Factory | Factory | Own scope | Own scope | Read |
| Audit log | Yes | Factory | No | No | No | No |

## Factory Isolation

- All factory-scoped queries must pass through `factoryScope(query, req, tableAlias)`.
- Non-SuperAdmin users are locked to `req.user.factory_id`; any `X-Factory-Id` header from those users is ignored.
- `SuperAdmin` may use `X-Factory-Id: <factory uuid>` to select a single active factory.
- `SuperAdmin` may use `X-Factory-Id: all` for aggregate views. In this mode `req.factoryId` is `null`, `req.isAllFactories` is `true`, and `factoryScope(query, req)` intentionally does not add a `factory_id` predicate.
- If `SuperAdmin` omits `X-Factory-Id`, the backend uses the SuperAdmin user's assigned factory, or the first active factory if the account has no factory assigned. Aggregate mode must be explicit.
- Factory-scoped writes must persist a concrete `factory_id`; aggregate mode is for read/report endpoints unless a route explicitly implements a safe multi-factory operation.
- Cross-factory assignments are not allowed unless a future workflow explicitly models transfer between factories.

## Implementation Rules

- Use `authorize(...)` from `src/middleware/auth`, which delegates to `core/rbac`.
- Use `ROLE_GROUPS` from `src/core/rbac` for shared access groups.
- Do not compare role strings inline in new code unless there is no reusable helper yet.
- Add tests for any new permission helper or cross-factory access rule.
