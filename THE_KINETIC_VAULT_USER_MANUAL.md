# 📘 The Kinetic Vault v2.0 — User Manual
## Intelligent ITAM & CMMS Platform for Manufacturing

**Version:** 2.0 (Stable)
**Release Date:** May 2026
**Languages Supported:** 🇺🇸 English, 🇻🇳 Vietnamese, 🇱🇦 Lao

---

## 1. Introduction
The Kinetic Vault is an enterprise-grade IT Asset Management (ITAM) and Computerized Maintenance Management System (CMMS) designed specifically for manufacturing environments. It provides full lifecycle tracking of hardware, software licenses, consumables, and maintenance operations across multiple factory sites.

---

## 2. Getting Started

### 2.1 Login
- Access the platform via your provided URL.
- Enter your **Email** and **Password**.
- **Default Credentials:** If your account was newly created, the default password is `changeme`. You will be prompted to change it in your Profile.

### 2.2 Language Selection
- Locate the flag icons in the bottom of the sidebar (or top-right on the Login page).
- Choose between **English**, **Tiếng Việt**, or **Lào** to switch the entire interface language instantly.

---

## 3. Dashboard
The Dashboard provides a high-level overview of your site's health:
- **Core Stats:** Total Assets, Active Users, Licenses, and Maintenance Costs.
- **Charts:** Breakdown of assets by Status and Category.
- **AI Alerts:** Intelligent notifications for expiring warranties, low stock, or EOL risks.
- **System Health:** Real-time monitoring of Database, SMTP, and Cron services.

---

## 4. Inventory Management

### 4.1 Managing Assets
- Navigate to **Inventory** to view all hardware.
- Use **Quick Search** (Name/Tag) or **Filters** (Category/Status/Dept).
- **Asset Detail:** Click any asset to see technical specs, full history, and depreciation data.

### 4.2 Bulk Operations
- Select multiple assets using checkboxes.
- A **Floating Action Bar** will appear at the bottom.
- Perform bulk status updates, assign to users, or export to CSV/Excel.

### 4.3 QR Codes & Labels
- Every asset has a unique QR code.
- View the QR code in the **Asset Detail sidebar**.
- Click **Print Label** to generate a professional asset tag for physical labeling.

---

## 5. Maintenance & CMMS

### 5.1 Work Orders (WO)
- Track repairs and inspections.
- Statuses: `Pending` → `In Progress` → `Completed`.
- Costs and labor time are tracked for each WO.

### 5.2 Preventive Maintenance (PM)
- Set up **Schedules** (e.g., "Clean Server Room every 30 days").
- The system automatically alerts technicians when a task is **Overdue**.

### 5.3 Incidents
- Employees can report issues directly from the **Requests** or **Maintenance** tab.
- IT can convert Incidents into Work Orders with one click.

---

## 6. Budget & Forecasting

### 6.1 Replacement Analysis
- The **Budget** module uses AI to score assets based on age, repair history, and criticality.
- Assets with high scores (Red/Yellow) are candidates for replacement in the next fiscal year.

### 6.2 Saving Forecasts
- Edit the **Estimated Cost** for replacements.
- Select items and click **Save Forecast** to create a budget snapshot for management approval.

---

## 7. Requests (IT & HR)

### 7.1 IT Requests
- Standard workflow for equipment requests, repairs, or transfers.
- Multi-stage approval process (Dept Manager → IT).

### 7.2 Onboarding / Offboarding (HR)
- **Onboarding:** HR submits new hire details. IT is notified to prep accounts (Office 365, etc.) and equipment.
- **Offboarding:** HR submits resignation notice. IT ensures accounts are locked and assets are recovered.

---

## 8. License Compliance
- Manage software licenses (Office 365, SAP, AutoCAD, etc.).
- Track **Used vs. Total** seats.
- **Compliance Score:** Visual indicator of over-subscription or unused licenses.
- **Sync Assets:** If personnel counts appear incorrect, use the **Sync Assets** button in the Staff Roster tab to automatically pull employee data from the Assets list.

---

## 9. Stock & Consumables
- Manage "Item Types" like Spare Parts, Raw Materials, or Consumables.
- Set **Minimum Stock Thresholds**.
- Automated **Low Stock Alerts** appear on the Dashboard when inventory drops.

---

## 10. System Administration

### 10.1 User Management
- Create and manage users with specific **Roles** (SuperAdmin, Admin, DeptManager, Employee).
- Assign users to **Factories** and **Departments** to enforce data isolation.

### 10.2 System Settings
- Manage the "Master Data": Categories, Locations, and Departments.
- Configure **Email (SMTP)** settings for automated notifications.

### 10.3 Audit Log
- Every action (Create, Update, Delete, Login) is logged.
- SuperAdmins can view the **JSON Diff** of any change to see exactly what was modified.

---

## 11. Troubleshooting
- **Missing Data:** Ensure you have the correct Factory selected in your profile.
- **Email Not Sending:** Check the SMTP configuration in *Settings > Email*.
- **Login Issues:** Contact your SuperAdmin to reset your password to `changeme`.

---
*© 2026 The Kinetic Vault — Precision IT Asset Management*
