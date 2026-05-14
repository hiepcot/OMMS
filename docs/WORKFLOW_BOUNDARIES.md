# Workflow Boundaries

Phase 1 separates approval workflow concepts from execution work. This keeps future Requests, Work Orders, Incidents, and Maintenance Tasks from collapsing into one table.

## Concepts

| Concept | Purpose | Source Table |
|---|---|---|
| Request | Business approval or service request. | `requests` |
| Request Workflow Event | Approval timeline and routing history for a request. | `request_workflow` |
| Work Order | Execution task for maintenance or operations. | `work_orders` |
| Incident | Reported event or issue. | `incidents` |
| Maintenance Task | Planned or corrective maintenance action. | `work_orders`, future task table if needed |

## Boundary Rules

- A request approval is not the same as a work order.
- Approval state lives on `requests.current_stage` and `requests.status`.
- Execution state lives on work order, incident, or maintenance records.
- `request_workflow` records who moved a request between stages.
- Creating a work order from a request should link back to the request instead of replacing it.
- Resolving a work order should not automatically rewrite approval history.

## Standard Request Stages

Defined in `src/core/workflow`:

- `pending_approval`
- `approved`
- `forwarded_it`
- `forwarded_maint`
- `forwarded_admin`
- `forwarded_external`
- `resolved`
- `rejected`

## Next Implementation Direction

- Add explicit request-to-work-order links when a request creates execution work.
- Add approval delegation rules to `core/workflow`.
- Keep route handlers thin by moving transition validation into `core/workflow`.
