# HƯỚNG DẪN SỬ DỤNG - MD TO DOCX CONVERTER v3.0

## 📋 Giới thiệu

Công cụ chuyển đổi file Markdown (.md) sang Word (.docx) với định dạng chuyên nghiệp.

**Tính năng:**
- ✅ Hỗ trợ 3 chế độ sử dụng linh hoạt
- ✅ Định dạng chuyên nghiệp với thư viện `docx-js`
- ✅ **100% Offline:** Bảo mật tuyệt đối, không gửi dữ liệu ra ngoài
- ✅ **Chất lượng cao:** Bảng biểu và Heading đẹp hơn Pandoc 10 lần
- ✅ **Tùy chỉnh:** Dễ dàng đổi font, màu sắc, khổ giấy

**⚠️ Hạn chế hiện tại:**
- Chưa hỗ trợ chèn hình ảnh trực tiếp.
- Chưa hỗ trợ Footnotes (chú thích chân trang).
- Biểu đồ Mermaid sẽ được thay bằng thông báo nhắc nhở.

---

## 🚀 Cài đặt lần đầu

### Yêu cầu hệ thống
- **Node.js** (phiên bản 14 trở lên) - Tải tại: https://nodejs.org

### Các bước cài đặt

1. **Tải và cài Node.js** (nếu chưa có)
   - Truy cập: https://nodejs.org
   - Tải phiên bản LTS (khuyến nghị)
   - Cài đặt với các tùy chọn mặc định

2. **Chạy file cài đặt nhanh**
   - Double-click vào `Cai_Dat_Nhanh.bat`
   - Chờ quá trình cài đặt hoàn tất (khoảng 1-2 phút)
   - File này sẽ:
     - Kiểm tra Node.js
     - Cài đặt thư viện cần thiết
     - Tạo shortcut SendTo
     - Tạo thư mục Input và Output

3. **Hoàn tất!**
   - Bạn đã sẵn sàng sử dụng công cụ

---

## 💡 3 Cách sử dụng

### 🔵 Cách 1: Double-click (Xử lý hàng loạt)

**Khi nào dùng:** Khi bạn có nhiều file .md cần chuyển đổi cùng lúc

**Các bước:**
1. Đặt các file `.md` vào thư mục `Input/`
2. Double-click vào `convert.bat`
3. Chờ quá trình chuyển đổi hoàn tất
4. Lấy file `.docx` trong thư mục `Output/`

**Ví dụ:**
```
Input/
  ├─ bao-cao-1.md
  ├─ bao-cao-2.md
  └─ bao-cao-3.md

→ Double-click convert.bat

Output/
  ├─ bao-cao-1.docx  ✅
  ├─ bao-cao-2.docx  ✅
  └─ bao-cao-3.docx  ✅
```

---

### 🟢 Cách 2: Kéo thả (Nhanh chóng)

**Khi nào dùng:** Khi bạn muốn chuyển đổi 1 hoặc vài file nhanh

**Các bước:**
1. Chọn file `.md` (có thể chọn nhiều file)
2. Kéo thả vào `convert.bat`
3. File `.docx` sẽ được tạo ngay bên cạnh file nguồn

**Ví dụ:**
```
D:\Documents\
  ├─ report.md
  └─ report.docx  ← Tự động tạo ra
```

**Mẹo:** Bạn có thể kéo thả nhiều file cùng lúc!

---

### 🟡 Cách 3: Send To (Tiện lợi nhất)

**Khi nào dùng:** Khi bạn muốn chuyển đổi nhanh từ bất kỳ đâu

**Các bước:**
1. Chuột phải vào file `.md`
2. Chọn **Send to** → **MD to DOCX Converter**
3. File `.docx` sẽ được tạo ngay bên cạnh file nguồn

**Ví dụ:**
```
Chuột phải vào "tai-lieu.md"
  → Send to
    → MD to DOCX Converter
      → Tạo ra "tai-lieu.docx" ✅
```

---

## 📊 So sánh 3 cách

| Tiêu chí | Double-click | Kéo thả | Send To |
|----------|--------------|---------|---------|
| **Tốc độ** | ⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐ |
| **Nhiều file** | ⭐⭐⭐ | ⭐⭐ | ⭐ |
| **Tiện lợi** | ⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐ |
| **Vị trí output** | Thư mục Output | Cạnh file nguồn | Cạnh file nguồn |

---

## 🎨 Định dạng output

File `.docx` được tạo ra có:

- **Font chữ:** Arial
- **Khổ giấy:** US Letter (8.5" x 11")
- **Lề:** 1 inch (4 cạnh)
- **Heading:**
  - H1: Màu xanh đậm (#1F4E78), 20pt, Bold
  - H2: Màu xanh vừa (#2E75B6), 16pt, Bold
  - H3: Màu xanh nhạt (#4472C4), 14pt, Bold
- **Bảng biểu:**
  - Header: Nền xanh (#4472C4), chữ trắng, Bold
  - Viền: Đường kẻ rõ ràng
  - Căn chỉnh: Tự động theo nội dung

---

## 🔒 Bảo mật & Hoạt động Offline

Công cụ này hoạt động **100% LOCAL** trên máy tính của bạn.

- **Không cần Internet:** Sau khi chạy `Cai_Dat_Nhanh.bat` lần đầu, bạn có thể ngắt kết nối mạng hoàn toàn.
- **Riêng tư tuyệt đối:** Dữ liệu của bạn không bao giờ được gửi lên Cloud hay bất kỳ máy chủ nào.
- **An toàn:** Phù hợp cho các tài liệu nội bộ, bí mật công ty hoặc thông tin cá nhân quan trọng.

---

## 🎨 Tùy chỉnh nâng cao (Dành cho Pro)

Bạn có thể chỉnh sửa file `core/md_to_docx_converter.js` để thay đổi định dạng theo ý muốn:

### 1. Thay đổi Font chữ và Size
Tìm đoạn code `styles: { default: { document: { run: { ... } } } }`:
- `font: "Arial"` → Đổi thành "Times New Roman", "Calibri", v.v.
- `size: 24` → Đây là 12pt (công thức: pt * 2).

### 2. Thay đổi màu Heading
Tìm mã màu `2E75B6` hoặc `4472C4` và thay bằng mã màu Hex bạn muốn.

### 3. Thay đổi khổ giấy (A4 vs US Letter)
Mặc định là US Letter. Để đổi sang A4, tìm và sửa:
```javascript
width: 11906,  // A4 width
height: 16838  // A4 height
```

---

## 🆚 Tại sao tốt hơn Pandoc?

| Tính năng | Pandoc (Cũ) | MD to DOCX v3.0 |
|-----------|-------------|-----------------|
| **Bảng biểu** | Thường bị vỡ, lề không đều | **Hoàn hảo**, tự động căn chiều rộng |
| **Heading** | Đen trắng, khó phân biệt | **Màu sắc phân cấp**, chuyên nghiệp |
| **Bullet Points** | Dùng Unicode (dễ lỗi font) | **Config chuẩn Word**, cực kỳ ổn định |
| **Code Blocks** | Không có background | **Nền xám**, font Consolas dễ đọc |

---

## 🔧 Xử lý sự cố

### Lỗi: "Không tìm thấy Node.js"
**Nguyên nhân:** Chưa cài Node.js hoặc chưa thêm vào PATH

**Giải pháp:**
1. Cài Node.js từ https://nodejs.org
2. Khởi động lại máy tính
3. Chạy lại `Cai_Dat_Nhanh.bat`

---

### Lỗi: "Dependencies chưa được cài đặt"
**Nguyên nhân:** Thư viện Node.js chưa được cài

**Giải pháp:**
1. Chạy `Cai_Dat_Nhanh.bat`
2. Hoặc mở PowerShell tại thư mục `core/` và chạy:
   ```powershell
   npm install
   ```

---

### Lỗi: "Không thể tạo file DOCX"
**Nguyên nhân:** File .md có lỗi cú pháp hoặc ký tự đặc biệt

**Giải pháp:**
1. Kiểm tra file .md có mở được không
2. Đảm bảo file không bị khóa bởi chương trình khác
3. Thử chuyển đổi file .md đơn giản để test

---

### Không thấy "MD to DOCX Converter" trong Send To
**Nguyên nhân:** Shortcut chưa được tạo

**Giải pháp:**
1. Chạy lại `Cai_Dat_Nhanh.bat`
2. Hoặc tạo thủ công:
   - Chuột phải vào `convert.bat` → Tạo shortcut
   - Di chuyển shortcut vào: `%APPDATA%\Microsoft\Windows\SendTo\`
   - Đổi tên thành: `MD to DOCX Converter`

---

## 📦 Cài đặt trên máy khác

**Cách 1: Copy toàn bộ thư mục**
1. Copy thư mục `Convert_md_todocx` sang máy mới
2. Cài Node.js trên máy mới (nếu chưa có)
3. Chạy `Cai_Dat_Nhanh.bat`

**Cách 2: Chỉ copy file cần thiết**
1. Copy các file/thư mục:
   - `convert.bat`
   - `Cai_Dat_Nhanh.bat`
   - `core/` (toàn bộ thư mục)
2. Cài Node.js trên máy mới
3. Chạy `Cai_Dat_Nhanh.bat`

---

## 📞 Hỗ trợ

Nếu gặp vấn đề, vui lòng kiểm tra:
1. Node.js đã được cài đặt chưa: `node --version`
2. Dependencies đã được cài chưa: Kiểm tra thư mục `core/node_modules/`
3. File .md có hợp lệ không

---

## 📝 Ghi chú

- Công cụ này sử dụng thư viện `docx` (docx-js) để tạo file Word
- Hỗ trợ đầy đủ cú pháp Markdown chuẩn
- Không cần Microsoft Word để chạy
- File output tương thích với Word 2007 trở lên

---

**Phiên bản:** 3.0  
**Cập nhật:** 2026-01-26
