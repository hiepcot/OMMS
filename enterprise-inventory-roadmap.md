# Enterprise Asset & Inventory Platform
## From IT Inventory to ERP-lite for Garment Factory

---

# 1. Vision

Current target:
- Build IT inventory management system

Long-term target:
- Expand into enterprise-wide inventory, procurement, warehouse, and internal asset management platform for garment factory operations.

The system should not be designed as:
> "IT inventory only"

It should be designed as:
> Enterprise Asset & Inventory Platform

---

# 2. Business Context

Garment factories usually have fragmented systems:

| Department | Managed Items |
|---|---|
| IT | Laptop, printer, scanner |
| Engineering | Sewing machines, spare parts |
| Warehouse | Consumables and materials |
| Purchasing | Vendor and PO |
| Accounting | Asset value and depreciation |
| Production | Material consumption |

This creates:
- Duplicate item data
- Difficult tracking
- No lifecycle management
- No centralized reporting

Goal:
- Create one shared inventory core
- Multiple modules connected together

---

# 3. System Architecture

# 3.1 Core Master Data

This is the foundation layer.

## Main Entities

### Item Master
Central item catalog.

Fields:
- Item Code
- Item Name
- Category
- Item Type
- Unit
- Status
- Barcode/QR
- Vendor
- Cost

---

### Category

Examples:
- IT Equipment
- Sewing Machine Parts
- Consumables
- Raw Materials
- Office Supplies

---

### Unit

Examples:
- PCS
- BOX
- KG
- METER
- ROLL

---

### Location

Examples:
- Main Warehouse
- IT Store
- Production Line A
- Factory Building B

---

### Vendor

Supplier information:
- Vendor code
- Contact
- Price history
- Lead time

---

### Employee

Used for:
- Asset assignment
- Material issue
- Approval workflow

---

### Department

Examples:
- IT
- Production
- QA
- HR
- Engineering

---

# 3.2 Inventory Engine

Shared transaction engine for all departments.

---

## Core Transaction Types

### IN
Examples:
- Purchase receive
- Return receive
- Transfer receive

---

### OUT
Examples:
- Issue to employee
- Consumption
- Scrap
- Vendor return

---

### TRANSFER
Examples:
- Warehouse A → Warehouse B
- IT Store → User
- Main warehouse → Production

---

### ADJUSTMENT
Examples:
- Stock correction
- Inventory audit adjustment

---

# IMPORTANT PRINCIPLE

Never update stock quantity directly.

Use:
- Transaction history
- Stock movement log

Inventory balance must be calculated from transactions.

This is ERP-standard architecture.

---

# 4. Asset Management Module

Specialized module for:
- IT assets
- Fixed assets

---

## IT Assets

Examples:
- Laptop
- Desktop
- Tablet
- Printer
- License

Features:
- Asset assignment
- Check-in/check-out
- Audit history
- QR scan
- Warranty tracking

---

## Fixed Assets

Examples:
- Sewing machines
- Compressors
- Air conditioners
- Cutting machines

Features:
- Maintenance tracking
- Asset lifecycle
- Department ownership
- Repair history

---

# 5. Consumable Management

Critical for garment factory operations.

Examples:
- Needles
- Thread
- Labels
- Packaging
- Gloves
- Machine oil

---

## Features

### Min/Max Stock
Define inventory thresholds.

---

### Reorder Point
Auto-alert when stock is low.

---

### Consumption Tracking
Track:
- Which production line consumes more
- Which department overuses materials

---

# 6. Procurement Module

Future expansion module.

---

# Procurement Workflow

```text
Department Request
    ↓
Manager Approval
    ↓
Purchase Request (PR)
    ↓
RFQ / Quotation
    ↓
Purchase Order (PO)
    ↓
Goods Receive Note (GRN)
    ↓
Inventory Update
    ↓
Invoice Matching
```

---

## Procurement Features

- Vendor comparison
- Approval workflow
- Price history
- Lead time tracking
- Budget control

---

# 7. Internal Store / Internal Supply Management

Used for internal company issuing.

Examples:
- IT issues laptops
- Engineering takes spare parts
- Production receives consumables

Can support:
- Internal charging
- Department budget tracking
- Usage analytics

---

# 8. Item Classification Strategy

Very important for scalability.

| Item Type | Example |
|---|---|
| Asset | Laptop |
| Consumable | Mouse |
| Spare Part | Sewing machine motor |
| Raw Material | Fabric |
| Tool | Screwdriver |
| Service | Maintenance |

---

# 9. Barcode / QR Strategy

Strongly recommended from beginning.

Every object should be scannable:
- Item
- Asset
- Employee
- Warehouse
- Shelf
- Transaction

---

## Benefits

- Faster operations
- Reduce human error
- Faster stock count
- Better audit control

---

# 10. Approval Workflow

Examples:

```text
Request Laptop
    ↓
Manager Approve
    ↓
IT Approve
    ↓
Store Issue
```

or

```text
Material Request
    ↓
Production Manager Approve
    ↓
Warehouse Issue
```

---

# 11. Multi-location Support

Factory environments usually contain:
- Multiple warehouses
- Multiple buildings
- Production lines
- Remote factories

System must support:
- Multi-location inventory
- Transfer tracking
- Location-based reporting

---

# 12. Recommended Technology Stack

## Option A — Fast Deployment (Low Code)

Recommended if company already uses Microsoft 365.

### Backend
- SharePoint List
- Dataverse

### Automation
- Power Automate

### Frontend
- Power Apps

### Reporting
- Power BI

---

## Option B — Scalable Enterprise Architecture

### Frontend
- React / Next.js

### Backend API
- .NET Core
- Node.js

### Database
- PostgreSQL

### Authentication
- Azure AD

### Mobile Scanner
- Zebra Android Devices

### Reporting
- Power BI

---

# 13. Recommended Development Roadmap

---

## Phase 1 — IT Inventory

Scope:
- IT asset tracking
- User assignment
- QR code
- Audit

---

## Phase 2 — Shared Inventory

Scope:
- Consumables
- Warehouse management
- Multi-department inventory

---

## Phase 3 — Procurement

Scope:
- PR
- PO
- Approval workflow
- Vendor management

---

## Phase 4 — Internal Store

Scope:
- Internal charging
- Budget tracking
- Consumption analytics
- Auto reorder

---
## Phase 5 — ERP-lite Platform

Scope:
- Maintenance management
- Vendor portal
- Production linkage
- Asset lifecycle
- Advanced reporting

---

# 14. Critical Design Principles

---

## DO NOT build screen-first

Bad approach:
- CRUD screens only
- Excel replacement

Good approach:
- Business workflow first
- Transaction engine first
- Lifecycle management first

---

# 15. Core Data Model

```text
Item Master
    ↓
Stock Transaction
    ↓
Inventory Balance

Request
    ↓
Approval
    ↓
Issue / Purchase

Asset
    ↓
Assignment
    ↓
Maintenance
    ↓
Retire
```

---

# 16. High ROI Features

| Feature | Benefit |
|---|---|
| QR Scan | Reduce loss |
| Approval Workflow | Reduce over-purchase |
| Min Stock Alert | Prevent shortages |
| Asset Assignment | Reduce missing devices |
| Cycle Count | Faster stock audit |
| Vendor History | Better purchasing decisions |
| Consumption Analytics | Track abnormal usage |

---

# 17. Final Recommendation

The most important thing:
- Build a strong transaction engine first
- Standardize master data
- Design scalable workflows

If designed correctly:
- IT inventory becomes enterprise platform
- Procurement and warehouse can reuse same core
- Future ERP integration becomes much easier

This architecture is suitable for:
- Medium to large garment factories
- Multi-site manufacturing
- ERP-lite transformation projects

---

# 18. Multi-Factory Architecture (Added Requirement)

The system must support multi-factory operations with complete data isolation for the following factories:
- Mascot Laos
- Mascot Vietnam
- Mascot GiaLai

**Key Rules:**
1. **Data Isolation**: Assets, Users, Departments, Locations, Stock, and Requests are strictly isolated per factory. A user from one factory cannot see or interact with data from another factory.
2. **SuperAdmin Privileges**: SuperAdmins can switch between factories to view and manage data, and can view a consolidated dashboard that aggregates data across all 3 factories.
3. **Shared Categories**: Asset Categories are shared across all 3 factories because the types of equipment are similar.
4. **No Asset Transfers**: Moving assets between factories is NOT permitted.
5. **User Assignment**: When creating a user, they must be assigned to a specific factory and their role is scoped to that factory.