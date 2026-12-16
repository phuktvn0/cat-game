# 📐 Luật Thiết Kế & Giao Diện Dự Án — Logistics Empire: Kho Mèo

Tài liệu này quy định các nguyên tắc bắt buộc khi thiết kế, bố trí giao diện (UI/UX) và phát triển tính năng mới cho dự án **Đế Chế Kho Vận — Ông Trùm Kho Hàng Mèo**.

## 1. Luật Bắt Buộc Về Khung Chơi (Hard Rule)

> **KHÔNG ĐƯỢC thiết kế hoặc đặt bất kỳ thành phần UI nào nằm ngoài khung chơi.**

- Mọi thành phần giao diện — bao gồm nút chức năng, biểu tượng (icon), thanh trạng thái, huy hiệu thông báo, banner sự kiện và hộp thoại (modal/dialog) — **phải nằm gọn bên trong khung chơi** (canvas tỷ lệ dọc `540×960`).
- **Cấm** chừa khoảng trống bên ngoài khung chơi (ví dụ `padding-top` trên `#app` để nhét thanh nút bên trên viền game).
- **Cấm** đặt nút nổi (`position: fixed`) vượt ra ngoài viền khung chơi trên cả màn hình máy tính lẫn điện thoại.
- Các hộp thoại overlay (`dialog`, modal đăng nhập, khung sự kiện, sổ tay kho) phải giới hạn kích thước gọn trong bề rộng và chiều cao của khung chơi.

## 2. Quy Ước Vị Trí Thành Phần UI

- **Đăng nhập / Tài khoản Cloud**: Đặt bên trong bảng **Cài đặt (`⚙ CÀI ĐẶT`)**, không đặt nút nổi ngoài màn hình chơi.
- **Sổ tay kho**: Hiển thị dạng **nút icon nhỏ gọn** nằm bên trong khung chơi, ở **cột bên trái ngay phía dưới nút `Thẻ Mèo`**, đồng bộ kích thước (`54×50`) và bo góc với các nút HUD bên cạnh.
- **Khung Sự Kiện Đăng Nhập 7 Ngày**: Hiển thị dạng khung modal gọn bên trong khung chơi, đồng bộ phong cách vẽ của dự án.

## 3. Đồng Bộ Phong Cách Hình Ảnh (Figma Art Direction)

Toàn bộ UI mới phải tuân theo bảng màu và phong cách vẽ ấm áp từ file Figma **`Logistics Empire - Kho Mèo art`**:

- **Nền chính (Kem giấy / Parchment)**: `#fff8eb` / `#fff9ef`
- **Viền nét vẽ (Nâu gỗ đậm)**: `#5c3d2e` / `#6b4226`
- **Điểm nhấn vàng mật ong (Header / Quà đặc biệt)**: `#ffe08a` → `#f5a623`
- **Nút hành động chính (Xanh ngọc / Mint)**: `#22c55e` / `#17584e`
- **Nút đóng / Cảnh báo (San hô)**: `#fb7185` / `#e85d5d`
- **Bo góc mềm mại, cảm giác thủ công ấm cúng**, tránh các khối vuông cứng hoặc màu neon lệch tông.
