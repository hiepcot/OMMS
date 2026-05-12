# 📘 HƯỚNG DẪN SỬ DỤNG - THE KINETIC VAULT
## Hệ Thống Quản Lý Tài Sản CNTT Doanh Nghiệp

**Phiên bản:** 1.0  
**Cập nhật:** 07/05/2026

---

## 📑 MỤC LỤC

1. [Giới thiệu](#1-giới-thiệu)
2. [Yêu cầu hệ thống](#2-yêu-cầu-hệ-thống)
3. [Cài đặt và Khởi chạy](#3-cài-đặt-và-khởi-chạy)
4. [Đăng nhập](#4-đăng-nhập)
5. [Tổng quan giao diện](#5-tổng-quan-giao-diện)
6. [Trang Dashboard](#6-trang-dashboard)
7. [Quản lý Tài sản (Assets)](#7-quản-lý-tài-sản-assets)
8. [Quản lý Yêu cầu (Requests)](#8-quản-lý-yêu-cầu-requests)
9. [Nhập dữ liệu (Import)](#9-nhập-dữ-liệu-import)
10. [Quản lý Người dùng (Users)](#10-quản-lý-người-dùng-users)
11. [Cài đặt hệ thống (Settings)](#11-cài-đặt-hệ-thống-settings)
12. [Hồ sơ cá nhân (Profile)](#12-hồ-sơ-cá-nhân-profile)
13. [Tài khoản mặc định](#13-tài-khoản-mặc-định)
14. [Câu hỏi thường gặp (FAQ)](#14-câu-hỏi-thường-gặp-faq)

---

## 1. Giới thiệu

**The Kinetic Vault** (hay **The Vault**) là hệ thống quản lý tài sản CNTT (IT Asset Management) dành cho doanh nghiệp. Hệ thống giúp:

- **Theo dõi tài sản** — Quản lý toàn bộ thiết bị IT (laptop, desktop, server, thiết bị mạng...)
- **Quản lý người dùng** — Phân quyền theo vai trò (Admin, Manager, User)
- **Xử lý yêu cầu** — Tiếp nhận và xử lý yêu cầu cấp/thu hồi thiết bị
- **Nhập dữ liệu hàng loạt** — Import từ file CSV/Excel
- **Báo cáo & Xuất dữ liệu** — Export dữ liệu tài sản
- **Cảnh báo AI** — Dự đoán và cảnh báo tình trạng thiết bị

---

## 2. Yêu cầu hệ thống

| Thành phần | Yêu cầu tối thiểu |
|---|---|
| **Hệ điều hành** | Windows 10/11, macOS, Linux |
| **Node.js** | Phiên bản 18 trở lên |
| **PostgreSQL** | Phiên bản 14 trở lên |
| **Trình duyệt** | Chrome, Edge, Firefox (phiên bản mới nhất) |
| **RAM** | Tối thiểu 4GB |
| **Ổ cứng** | 500MB trống |

---

## 3. Cài đặt và Khởi chạy

### 3.1. Cài đặt lần đầu

```bash
# Bước 1: Cài đặt dependencies cho backend
npm install

# Bước 2: Cài đặt dependencies cho frontend
cd client
npm install
cd ..

# Bước 3: Tạo file cấu hình
# Copy file .env.example thành .env và chỉnh sửa thông tin database
```

### 3.2. Cấu hình Database

Tạo database PostgreSQL:

```sql
CREATE DATABASE vault_inventory;
CREATE USER vault_admin WITH PASSWORD 'vault_secret_2026';
GRANT ALL PRIVILEGES ON DATABASE vault_inventory TO vault_admin;
```

Chạy migration:

```bash
# Kết nối vào database và chạy các file SQL theo thứ tự:
# 1. migrations/001_initial_schema.sql
# 2. migrations/002_seed_data.sql
```

### 3.3. Khởi chạy ứng dụng

```bash
# Cửa sổ Terminal 1 — Chạy Backend (API Server)
node src/app.js
# Server chạy tại: http://localhost:3000

# Cửa sổ Terminal 2 — Chạy Frontend (Giao diện web)
cd client
npx vite --host
# Giao diện web tại: http://localhost:5173
```

> **Lưu ý:** Cần mở 2 cửa sổ Terminal riêng biệt cho Backend và Frontend.

---

## 4. Đăng nhập

### 4.1. Truy cập trang đăng nhập

Mở trình duyệt và truy cập: **http://localhost:5173**

Hệ thống sẽ hiển thị trang đăng nhập với giao diện tối (dark theme) chuyên nghiệp.

### 4.2. Thông tin đăng nhập

Nhập thông tin sau:

| Trường | Giá trị |
|---|---|
| **Email** | `admin@vault.local` |
| **Mật khẩu** | `vault1234` |

Nhấn nút **"Sign In"** để đăng nhập.

### 4.3. Đăng xuất

Nhấn vào nút **"Logout"** ở phía dưới thanh bên trái để đăng xuất khỏi hệ thống.

---

## 5. Tổng quan giao diện

Sau khi đăng nhập, giao diện chính gồm 2 phần:

### 5.1. Thanh bên trái (Sidebar)

Thanh điều hướng bên trái chứa các mục:

| Biểu tượng | Tên mục | Chức năng |
|---|---|---|
| 📊 | **Dashboard** | Tổng quan hệ thống |
| 📦 | **Assets** | Quản lý tài sản |
| 📋 | **Requests** | Quản lý yêu cầu |
| ⬆️ | **Import** | Nhập dữ liệu |
| 👥 | **Users** | Quản lý người dùng |
| ⚙️ | **Settings** | Cài đặt hệ thống |

Phía dưới thanh bên:
- **Logout** — Đăng xuất
- **Thông tin người dùng** — Hiển thị tên, vai trò. Nhấn vào để mở trang Hồ sơ cá nhân.

### 5.2. Vùng nội dung chính

Phần bên phải hiển thị nội dung của trang đang chọn.

---

## 6. Trang Dashboard

Dashboard là trang tổng quan, hiển thị:

### 6.1. Thanh công cụ phía trên

- **Nút "Export"** — Xuất dữ liệu báo cáo
- **Nút "+ New Asset"** — Thêm tài sản mới nhanh

### 6.2. Biểu đồ thống kê

- **Phân bổ theo Phòng ban** — Biểu đồ thể hiện số lượng thiết bị theo từng phòng ban.
- **Tài sản theo Danh mục** — Biểu đồ tài sản theo danh mục (Laptop, Desktop, Server...).

> **💡 Mẹo:** Bạn có thể nhấn (click) trực tiếp vào các thẻ thống kê (Tổng số tài sản, Số lượng cần thay thế...) hoặc các phần của biểu đồ để xem ngay danh sách chi tiết các tài sản tương ứng trong trang **Assets**.

### 6.3. AI Predictive Alerts

Khu vực cảnh báo thông minh sử dụng AI để dự đoán:
- Thiết bị sắp hết bảo hành
- Thiết bị cần bảo trì
- Trạng thái: "All systems operational" nghĩa là mọi thứ hoạt động bình thường

---

## 7. Quản lý Tài sản (Assets)

### 7.1. Xem danh sách tài sản

Trang Assets hiển thị bảng danh sách tất cả tài sản IT với các cột:

| Cột | Mô tả |
|---|---|
| **Asset Tag** | Mã tài sản (VD: VAULT-L001) |
| **Name** | Tên thiết bị |
| **Category** | Loại thiết bị (Laptop, Desktop, Server...) |
| **Status** | Trạng thái (Active, In Storage, Maintenance...) |
| **Assigned To** | Người được giao sử dụng |
| **Location** | Vị trí đặt thiết bị |
| **Purchase Date** | Ngày mua |

### 7.2. Tìm kiếm và Lọc

- **Ô tìm kiếm** — Nhập từ khóa để tìm tài sản theo tên, mã, hoặc vị trí
- **Bộ lọc trạng thái** — Lọc theo: All, Active, In Storage, Maintenance, Retired
- **Bộ lọc danh mục** — Lọc theo loại thiết bị

### 7.3. Thêm tài sản mới

1. Nhấn nút **"+ New Asset"** (góc phải trên)
2. Điền thông tin vào form:
   - **Asset Tag** — Mã tài sản (bắt buộc, phải duy nhất)
   - **Name** — Tên thiết bị
   - **Category** — Chọn loại thiết bị
   - **Status** — Chọn trạng thái
   - **Serial Number** — Số serial
   - **Purchase Date** — Ngày mua
   - **Purchase Cost** — Giá mua
   - **Location** — Vị trí
   - **Assigned To** — Giao cho ai sử dụng
   - **Notes** — Ghi chú thêm
3. Nhấn **"Save"** để lưu

### 7.4. Chỉnh sửa tài sản

1. Nhấn vào hàng tài sản cần sửa trong bảng
2. Chỉnh sửa thông tin trong form chi tiết
3. Nhấn **"Save"** để lưu thay đổi

### 7.5. Xóa tài sản

1. Chọn tài sản cần xóa
2. Nhấn nút **"Delete"** (biểu tượng thùng rác)
3. Xác nhận xóa trong hộp thoại

### 7.6. Xuất dữ liệu (Export)

Nhấn nút **"Export"** để tải xuống danh sách tài sản dưới dạng file CSV.

---

## 8. Quản lý Yêu cầu (Requests)

### 8.1. Xem danh sách yêu cầu

Trang Requests hiển thị các yêu cầu liên quan đến tài sản:

| Cột | Mô tả |
|---|---|
| **Request ID** | Mã yêu cầu |
| **Type** | Loại yêu cầu (Cấp mới, Thu hồi, Sửa chữa...) |
| **Requester** | Người yêu cầu |
| **Status** | Trạng thái (Pending, Approved, Rejected, Completed) |
| **Priority** | Độ ưu tiên (Low, Medium, High, Critical) |
| **Created** | Ngày tạo |

### 8.2. Tạo yêu cầu mới

1. Nhấn nút **"+ New Request"**
2. Điền thông tin:
   - **Request Type** — Loại yêu cầu
   - **Priority** — Độ ưu tiên
   - **Description** — Mô tả chi tiết
   - **Asset** — Tài sản liên quan (nếu có)
3. Nhấn **"Submit"**

### 8.3. Duyệt yêu cầu (dành cho Admin/Manager)

1. Nhấn vào yêu cầu có trạng thái **"Pending"**
2. Xem chi tiết yêu cầu
3. Chọn:
   - ✅ **Approve** — Duyệt yêu cầu
   - ❌ **Reject** — Từ chối yêu cầu

### 8.4. Trạng thái yêu cầu

| Trạng thái | Ý nghĩa | Màu sắc |
|---|---|---|
| **Pending** | Đang chờ duyệt | 🟡 Vàng |
| **Approved** | Đã duyệt | 🟢 Xanh lá |
| **Rejected** | Đã từ chối | 🔴 Đỏ |
| **Completed** | Đã hoàn thành | 🔵 Xanh dương |

---

## 9. Nhập dữ liệu (Import)

### 9.1. Chuẩn bị file

Hệ thống hỗ trợ nhập từ file **CSV** hoặc **Excel (.xlsx)**.

File cần có các cột theo đúng format:

```
asset_tag, name, category, status, serial_number, purchase_date, purchase_cost, location
```

### 9.2. Thực hiện Import

1. Truy cập trang **Import**
2. Nhấn nút **"Choose File"** hoặc kéo thả file vào vùng upload
3. Hệ thống sẽ hiển thị bản xem trước (Preview) dữ liệu
4. Kiểm tra dữ liệu và nhấn **"Import"** để xác nhận
5. Hệ thống sẽ báo kết quả: số bản ghi thành công / thất bại

### 9.3. Tải file mẫu

Nhấn **"Download Template"** để tải file CSV mẫu với đúng định dạng yêu cầu.

> **Lưu ý:** Mã tài sản (Asset Tag) phải là duy nhất. Nếu trùng, bản ghi đó sẽ bị bỏ qua.

---

## 10. Quản lý Người dùng (Users)

### 10.1. Xem danh sách người dùng

Trang Users hiển thị tất cả tài khoản trong hệ thống:

| Cột | Mô tả |
|---|---|
| **Name** | Họ tên |
| **Email** | Địa chỉ email |
| **Role** | Vai trò (SuperAdmin, Admin, Manager, User) |
| **Department** | Phòng ban |
| **Status** | Trạng thái (Active, Inactive) |

### 10.2. Phân quyền vai trò

| Vai trò | Quyền hạn |
|---|---|
| **SuperAdmin** | Toàn quyền hệ thống, quản lý người dùng, cài đặt |
| **Admin** | Quản lý tài sản, duyệt yêu cầu, xem báo cáo |
| **Manager** | Quản lý tài sản phòng ban, tạo/duyệt yêu cầu |
| **User** | Xem tài sản được giao, tạo yêu cầu |

### 10.3. Thêm người dùng mới

1. Nhấn nút **"+ Add User"**
2. Điền thông tin:
   - **First Name / Last Name** — Họ và tên
   - **Email** — Địa chỉ email (dùng để đăng nhập)
   - **Password** — Mật khẩu
   - **Role** — Vai trò
   - **Department** — Phòng ban
3. Nhấn **"Save"**

### 10.4. Chỉnh sửa / Vô hiệu hóa người dùng

- **Chỉnh sửa**: Nhấn vào người dùng → Sửa thông tin → Save
- **Vô hiệu hóa**: Chuyển trạng thái sang "Inactive" (người dùng sẽ không thể đăng nhập)

---

## 11. Cài đặt hệ thống (Settings)

Trang Settings cho phép tùy chỉnh các thiết lập chung:

### 11.1. Cài đặt chung (General)

- **Tên tổ chức** — Tên hiển thị trên hệ thống
- **Múi giờ** — Thiết lập múi giờ
- **Ngôn ngữ** — Chọn ngôn ngữ hiển thị

### 11.2. Cài đặt tài sản (Asset Settings)

- **Tiền tố mã tài sản** — Prefix cho Asset Tag (mặc định: VAULT)
- **Danh mục tài sản** — Thêm/sửa/xóa các loại thiết bị
- **Vị trí** — Quản lý danh sách địa điểm

### 11.3. Cài đặt thông báo (Notifications)

- **Email thông báo** — Bật/tắt gửi email khi có yêu cầu mới
- **Cảnh báo bảo hành** — Số ngày trước khi hết hạn bảo hành

> **Lưu ý:** Chỉ tài khoản **SuperAdmin** và **Admin** mới có quyền truy cập trang Settings.

---

## 12. Hồ sơ cá nhân (Profile)

### 12.1. Truy cập

Nhấn vào **tên người dùng** ở phía dưới thanh bên trái.

### 12.2. Thông tin hiển thị

- **Ảnh đại diện** — Avatar (chữ cái đầu tên)
- **Họ tên** — Tên đầy đủ
- **Email** — Địa chỉ email
- **Vai trò** — Role trong hệ thống
- **Phòng ban** — Department

### 12.3. Đổi mật khẩu

1. Nhấn **"Change Password"**
2. Nhập mật khẩu hiện tại
3. Nhập mật khẩu mới (tối thiểu 8 ký tự)
4. Xác nhận mật khẩu mới
5. Nhấn **"Update Password"**

---

## 13. Tài khoản mặc định

Sau khi cài đặt, hệ thống có sẵn các tài khoản sau:

| Email | Mật khẩu | Vai trò | Tên |
|---|---|---|---|
| `admin@vault.local` | `vault1234` | SuperAdmin | System Admin |
| `jdoe@company.com` | `vault1234` | Admin | John Doe |
| `asmith@company.com` | `vault1234` | Manager | Alice Smith |

> ⚠️ **Bảo mật:** Hãy đổi mật khẩu mặc định ngay sau khi cài đặt trong môi trường production!

---

## 14. Câu hỏi thường gặp (FAQ)

### Q: Không đăng nhập được?
**A:** Kiểm tra:
1. Backend server đã chạy chưa (`node src/app.js` → thấy "running on port 3000")
2. PostgreSQL đang chạy chưa
3. Email và mật khẩu đúng chưa (phân biệt hoa/thường)

### Q: Trang web trắng hoặc lỗi kết nối?
**A:** Đảm bảo:
1. Backend đang chạy ở port 3000
2. Frontend đang chạy ở port 5173
3. File `.env` đã cấu hình đúng thông tin database

### Q: Không thấy dữ liệu tài sản?
**A:** Chạy file seed data:
```bash
psql -U vault_admin -d vault_inventory -f migrations/002_seed_data.sql
```

### Q: Muốn reset toàn bộ dữ liệu?
**A:** Chạy lại migration từ đầu:
```bash
psql -U vault_admin -d vault_inventory -f migrations/001_initial_schema.sql
psql -U vault_admin -d vault_inventory -f migrations/002_seed_data.sql
```

### Q: Export không hoạt động?
**A:** Kiểm tra thư mục `uploads/` đã tồn tại trong thư mục gốc dự án. Nếu chưa, tạo bằng lệnh:
```bash
mkdir uploads
```

---

## 📞 Hỗ trợ kỹ thuật

Nếu gặp vấn đề, vui lòng:
1. Kiểm tra file `DEVLOG.md` để xem nhật ký phát triển
2. Xem log lỗi trong terminal đang chạy backend
3. Liên hệ đội ngũ phát triển

---

*Tài liệu này được tạo cho dự án The Kinetic Vault — Enterprise IT Command.*  
*© 2026 The Kinetic Vault Team*
