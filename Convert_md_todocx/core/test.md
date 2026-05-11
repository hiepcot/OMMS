# 📊 File Test Markdown

Đây là file test để kiểm tra chất lượng chuyển đổi.

---

## 1. Headings (Tiêu đề)

### 1.1. Heading cấp 3

#### 1.1.1. Heading cấp 4

Các heading phải có màu sắc phân cấp rõ ràng.

---

## 2. Text Formatting (Định dạng văn bản)

Đây là **chữ đậm** và đây là *chữ nghiêng*.

Đây là **_chữ vừa đậm vừa nghiêng_**.

Đây là `inline code` trong câu.

---

## 3. Lists (Danh sách)

### 3.1. Bullet List

- Item 1
- Item 2
- Item 3
  - Sub-item 3.1
  - Sub-item 3.2

### 3.2. Numbered List

1. Bước đầu tiên
2. Bước thứ hai
3. Bước thứ ba

### 3.3. Checkbox List

- [x] Đã hoàn thành
- [ ] Chưa hoàn thành
- [x] Đã xong rồi

---

## 4. Tables (Bảng biểu)

### 4.1. Bảng đơn giản

| STT | Tên sản phẩm | Giá | Số lượng |
|-----|--------------|-----|----------|
| 1 | Laptop Dell | 15,000,000₫ | 10 |
| 2 | MacBook Pro | 35,000,000₫ | 5 |
| 3 | iPad Air | 18,000,000₫ | 8 |

### 4.2. Bảng phức tạp

| Metrics | Q1 2024 | Q2 2024 | Q3 2024 | YoY Growth |
|---------|---------|---------|---------|------------|
| Revenue | 100M | 120M | 150M | +25% |
| Profit | 20M | 25M | 35M | +40% |
| Users | 10K | 15K | 22K | +120% |

---

## 5. Code Blocks (Khối mã)

### 5.1. Python Code

```python
def calculate_revenue(price, quantity):
    """Tính doanh thu"""
    return price * quantity

# Ví dụ sử dụng
revenue = calculate_revenue(1000, 100)
print(f"Doanh thu: {revenue:,}₫")
```

### 5.2. JavaScript Code

```javascript
function greet(name) {
    console.log(`Hello, ${name}!`);
}

greet("World");
```

### 5.3. SQL Query

```sql
SELECT 
    customer_name,
    SUM(order_amount) as total_spent
FROM orders
WHERE order_date >= '2024-01-01'
GROUP BY customer_name
ORDER BY total_spent DESC
LIMIT 10;
```

---

## 6. Blockquotes (Trích dẫn)

> Đây là một trích dẫn quan trọng.
> Nó có thể kéo dài nhiều dòng.

> **Lưu ý:** Trích dẫn nên được hiển thị với border bên trái.

---

## 7. Links (Liên kết)

Truy cập [Google](https://google.com) để tìm kiếm.

Documentation: [Node.js Docs](https://nodejs.org/docs)

---

## 8. Horizontal Rules (Đường kẻ ngang)

Đường kẻ ngang giúp phân tách nội dung:

---

Phần tiếp theo ở đây.

---

## 9. Mermaid Diagram (Sẽ bị bỏ qua)

```mermaid
graph TD
    A[Start] --> B{Decision}
    B -->|Yes| C[OK]
    B -->|No| D[Cancel]
```

→ Biểu đồ Mermaid sẽ được thay bằng note: *[Biểu đồ được bỏ qua trong phiên bản in]*

---

## 10. Special Characters (Ký tự đặc biệt)

- Checkmark: ✅ ❌ ⚠️
- Currency: $ € £ ¥ ₫
- Math: ± × ÷ ≈ ≠
- Arrows: → ← ↑ ↓ ⇒ ⇐

---

## 11. Nested Structures (Cấu trúc lồng nhau)

### 11.1. List với nhiều cấp

1. Main item 1
   - Sub-item A
   - Sub-item B
     - Sub-sub-item i
     - Sub-sub-item ii
2. Main item 2
   - Sub-item C
   
### 11.2. Table với formatted content

| Feature | Pandoc | **docx-js** | Status |
|---------|--------|-------------|--------|
| Tables | ⚠️ OK | ✅ **Perfect** | Better |
| Headings | ⚠️ No color | ✅ **Colored** | Better |
| Code | ❌ Plain | ✅ **Styled** | Better |

---

## 12. Metadata (Thông tin meta)

**Tên file:** test.md  
**Người tạo:** System  
**Ngày tạo:** 2026-01-15  
**Phiên bản:** 1.0  

---

## ✅ Kết luận

File test này bao gồm tất cả các định dạng markdown phổ biến.

Nếu tất cả hiển thị đúng trong file .docx, converter hoạt động tốt! 🎉

---

**© 2026 - Test File for Markdown to Word Converter v2.0**
