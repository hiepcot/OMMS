# 🛡️ The Kinetic Vault — Project Standards & Rules

Tài liệu này chứa các quy tắc logic và kỹ thuật đã được thống nhất. **Bắt buộc kiểm tra trước khi sửa đổi code.**

## 1. Logic Nghiệp vụ (Business Logic)

### 🚪 Quy trình Offboarding
- **KHÔNG** xóa trực tiếp (Hard Delete) nhân viên hay tài khoản.
- Việc xóa/vô hiệu hóa phải thực hiện qua kết quả của yêu cầu **Offboarding**.
- Khi Offboarding hoàn tất:
  1. Thu hồi toàn bộ Assets (chuyển trạng thái về Available, xóa `assigned_user_id`).
  2. Thu hồi License (giảm `assigned_quantity` hoặc xóa phân bổ).
  3. Vô hiệu hóa tài khoản (chuyển `is_active = false`).
  4. Chuyển trạng thái nhân sự sang `Terminated`.

### 👤 Onboarding
- Khi Onboarding hoàn tất (IT Provisioning):
  1. Tự động tạo bản ghi trong `users` (nếu chưa có).
  2. Tự động tạo bản ghi trong `staff_roster`.
  3. Tự động tạo bản ghi `Personnel` asset để quản lý hồ sơ.

## 2. Quy chuẩn Kỹ thuật (Technical Standards)

### 🏗️ Database & Queries
- **ID-Based Lookups:** Sử dụng ID (Integer/UUID) làm khóa chính/ngoại để truy vấn. Hạn chế tối đa việc dùng Email string để match dữ liệu trong các xử lý quan trọng.
- **Transactions:** Mọi luồng xử lý ghi dữ liệu vào nhiều bảng (Onboarding, Offboarding, Checkout) **PHẢI** sử dụng `db.transaction()`.
- Automated Provisioning: Onboarding completion MUST trigger automated software license creation/increment.
- License Pool Tracking: Each software license asset acts as a pool. `total_seats` increments when a new user is provisioned with that software.
- Visual Feedback: Always use utilization bars (Assigned/Total) in license lists for premium UI/UX.
- Multi-Factory Integrity: Automated records must inherit the `factory_id` from the source request, regardless of the current session factory.
- **PostgreSQL Compatibility:** Tuyệt đối không dùng `.join().update()` của Knex vì Postgres không hỗ trợ. Sử dụng pattern:
  ```javascript
  const ids = await db('table').where(...).pluck('id');
  await db('table').whereIn('id', ids).update(...);
  ```
- **Factory Isolation:** Mọi query phải lọc theo `factory_id`. Với SuperAdmin, nếu `req.factoryId` là null thì cho phép xem toàn bộ (Aggregate view).

### 🌐 Frontend & UI/UX
- **i18n:** Luôn cập nhật đồng thời `client/src/i18n/vi.js` và `en.js`.
- **Form Pre-fill:** Tận dụng dữ liệu từ yêu cầu (như Manager Email) để tự động điền vào các bước xử lý tiếp theo của IT.
- **Modals:** Khi một tiến trình đã `Completed`, phải khóa (disable) hoặc ẩn các nút hành động để tránh gửi yêu cầu trùng lặp.
- **Defensive UI:** Hiển thị Spinner khi đang tìm kiếm/tải dữ liệu và có thông báo "Không tìm thấy" rõ ràng.

### 🛡️ Code Defensive (Phòng thủ)
- Khi backend sử dụng các cột mới vừa thêm từ Migration (như `roster_id`, `user_id` trong bảng requests), phải bọc trong block `try...catch` hoặc kiểm tra sự tồn tại của cột để tránh lỗi 500 nếu Migration chưa được chạy ở môi trường của người dùng khác.

---
*Cập nhật lần cuối: 12/05/2026*
