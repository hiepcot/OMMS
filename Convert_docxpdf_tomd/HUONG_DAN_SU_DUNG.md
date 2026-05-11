# Hướng dẫn sử dụng MarkItDown Converter

## 📁 Cấu trúc thư mục

```
Convert_docxpdf_tomd\
├── Input\          ← Đặt file cần chuyển đổi vào đây
├── Output\         ← File .md được xuất ra đây
└── convert.bat     ← Nút bấm chuyển đổi
```

## 🚀 Cách sử dụng

### Chế độ A: Kéo-thả hoặc Xử lý 1 file (Lưu tại chỗ - New! ⚡)

1. Kéo file PDF/DOCX/PPTX vào file `convert.bat`.
2. Chương trình sẽ tự động chuyển đổi và **lưu file .md ngay tại thư mục chứa file gốc** (cạnh file nguồn).
3. Cách này giúp bạn làm việc linh hoạt ở bất kỳ thư mục nào trên máy tính.

### Chế độ B: Quét hàng loạt thư mục Input (Lưu vào Output)

1. Đặt tất cả file cần chuyển đổi vào thư mục `Input\`.
2. Double-click vào file `convert.bat` (không kéo thả file nào vào).
3. Chương trình tự động quét và chuyển đổi tất cả file trong đó.
4. Các file .md kết quả sẽ được gom lại tại thư mục `Output\`.

### Chế độ C: Ra lệnh cho AI (Tiện lợi nhất 🤖)

1. Bạn chỉ cần mở file hoặc cung cấp đường dẫn cho trợ lý AI (tôi).
2. Ra lệnh: *"Hãy chuyển đổi file này sang Markdown"*.
3. AI sẽ tự động gọi script và **lưu file .md ngay tại chỗ** giúp bạn.

### Chế độ D: Enhanced Mode 📝 (Dành cho file DOCX)

Chế độ nâng cao dành riêng cho file DOCX có:
- **Tracked Changes** (chỉnh sửa chưa Accept)
- **Heading structure** cần giữ nguyên (H1-H6)
- **Danh sách đánh số** cần format chuẩn

**Cách sử dụng:**
1. Kéo file DOCX vào `convert.bat`
2. Nếu file có tracked changes, bạn sẽ được hỏi chọn chế độ:
   - **[1] Standard Mode**: Nhanh, dùng MarkItDown
   - **[2] Enhanced Mode**: Giữ tracked changes, headings

**Quy ước hiển thị tracked changes:**

| Ký hiệu | Ý nghĩa |
|---------|---------|
| `[+text+]` | Nội dung được **thêm vào** |
| `[-text-]` | Nội dung bị **xóa đi** |


## 📝 Định dạng được hỗ trợ

- ✅ PDF (.pdf)
- ✅ Word (.docx, .doc)
- ✅ PowerPoint (.pptx, .ppt)

## ⚙️ Thông tin kỹ thuật

- **Python**: 3.10.0
- **MarkItDown**: 0.1.4
- **Extras đã cài**: pdf, docx, pptx

## 🔧 Xử lý lỗi

Nếu gặp lỗi "markitdown không được nhận diện", chương trình sẽ tự động dùng fallback:
```
python -m markitdown
```

## ✅ Đã kiểm tra

- [x] Python 3.10.0 hoạt động
- [x] pip hoạt động
- [x] MarkItDown đã cài đặt
- [x] Lệnh `markitdown` hoạt động
- [x] Thư mục Input và Output đã tạo
- [x] File convert.bat hoạt động
- [x] Test chuyển đổi file DOCX → Markdown thành công

## 📞 Hỗ trợ

Nếu cần cài đặt lại hoặc gặp vấn đề, chạy lệnh sau trong PowerShell:

```powershell
cd "d:\AUTOMATION_ACTION\Convert_docxpdf_tomd"
pip install "markitdown[pdf, docx, pptx]"
```

## 💻 Di chuyển sang máy tính mới

Để mang toàn bộ công cụ này sang máy tính khác, bạn chỉ cần:

1. Copy nguyên thư mục `Convert_docxpdf_tomd` sang máy mới.
2. Đảm bảo máy mới đã cài **Python** (từ Microsoft Store hoặc python.org).
3. Chạy file **`Cai_Dat_Nhanh.bat`** bên trong thư mục.
    - File này sẽ tự cài đặt MarkItDown và tự tạo luôn Shortcut trong menu **Send to** cho bạn.

---

**Lưu ý**: Đảm bảo Python đã được thêm vào PATH. Nếu chưa, tải Python từ [python.org](https://python.org) và tick "Add python.exe to PATH" khi cài đặt.

