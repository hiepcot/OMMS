# 🔐 The Kinetic Vault

**Enterprise IT Asset Management System**

Hệ thống quản trị tài sản CNTT doanh nghiệp, triển khai nội bộ (On-Premises), hỗ trợ phân quyền theo phòng ban.

---

## 🚀 Tính năng chính

| Module | Mô tả |
|--------|-------|
| 📊 **Dashboard** | Thống kê tổng quan, biểu đồ phân bổ theo phòng ban/loại thiết bị, cảnh báo AI |
| 📦 **Inventory** | CRUD tài sản IT, filter/search/pagination, upload ảnh, JSONB specs |
| 🔧 **Requests** | Kanban board quản lý yêu cầu sửa chữa/mua mới/chuyển đổi |
| 📥 **Import Wizard** | Upload Excel/CSV → Mapping cột → Preview → Commit |
| 🛡️ **RBAC** | 3 vai trò (SuperAdmin, DeptManager, Employee) × 7 phòng ban |

## 🏗️ Tech Stack

- **Backend:** Node.js 20 + Express 4
- **Frontend:** React 19 + Vite 8
- **Database:** PostgreSQL 16 (UUID, JSONB, GIN Index)
- **Auth:** JWT + bcryptjs
- **Deployment:** Docker Compose

## 📁 Cấu trúc dự án

```
├── src/                    # Backend Express API
│   ├── routes/             # 11 route files (auth, assets, dashboard, ...)
│   ├── middleware/          # JWT auth, RBAC, file upload
│   └── config/             # Database, migration, seed
├── client/                 # Frontend React SPA
│   └── src/
│       ├── pages/          # Dashboard, Inventory, Requests, Import, Login
│       ├── context/        # AuthContext (JWT session)
│       └── api.js          # REST API layer
├── migrations/             # PostgreSQL schema + seed data
├── docker-compose.yml      # Docker deployment
└── Dockerfile              # Multi-stage build
```

## ⚡ Quick Start

### Docker (Recommended)
```bash
docker compose up -d --build
# Access: http://localhost:3001
```

### Manual
```bash
# 1. Setup PostgreSQL
psql -f migrations/001_initial_schema.sql
psql -f migrations/002_seed_data.sql

# 2. Build frontend
cd client && npm install && npm run build && cd ..

# 3. Start server
npm install && npm start
```

## 👤 Demo Accounts

All passwords: `vault1234`

| Email | Role | Department |
|-------|------|-----------|
| admin@vault.local | SuperAdmin | Admin |
| tran.a@vault.local | DeptManager | Production |
| nguyen.d@vault.local | DeptManager | Logistics |
| vo.e@vault.local | DeptManager | Finance |
| bui.h@vault.local | Employee | Production |

## 🛡️ RBAC Matrix

| Feature | SuperAdmin | DeptManager | Employee |
|---------|-----------|-------------|----------|
| Dashboard | All company | Own dept only | Own assets only |
| View assets | All | Own dept | Assigned to them |
| CRUD assets | ✅ | Own dept | ❌ |
| Requests | All | Own dept | Own only |
| Import data | ✅ | ❌ | ❌ |

## 📄 License

Private — Internal use only.
