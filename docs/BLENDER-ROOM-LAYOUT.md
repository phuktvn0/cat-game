# Cat Game · Bố trí vật phẩm theo ô

## Phạm vi

Làm lại vật phẩm trong phòng bằng Blender, tách vật có tương tác khỏi nền tĩnh. Giữ logic nhập → soạn → xuất, kinh tế, nhiệm vụ, mở khóa, quảng cáo và bản lưu game gốc. Thiết lập bố trí là phần bổ sung, không phải điều kiện để chơi game. Đồ họa phòng thay thế không ảnh hưởng trình tự nâng cấp.

## Tham khảo cách tương tác

| Nguồn chính thức | Cách áp dụng |
| --- | --- |
| [HYDE RUN: Room Decor](https://hyderun.com/en/help/) | Tách bố trí từng tầng, xoay 90° mỗi lần, hiển thị khi vướng và xác nhận trước khi đặt. |
| [Township: Rearranging buildings](https://playrix.helpshift.com/hc/en/3-township/faq/15052-removing-or-rearranging-buildings-in-my-town/) | Tách thao tác chọn/di chuyển khỏi bấm sử dụng vật; không dùng nhấn/di chuyển thông thường để thay đổi bố trí. |
| [Hay Day: Edit Mode](https://support.supercell.com/hay-day/en/articles/edit-mode.html) | Giữ trạng thái đang thử và bố trí đã xác nhận riêng biệt; không để sửa bố trí làm mất đồ thiết yếu. |

Tham khảo hành vi, không dùng tài sản hình ảnh của các game trên. Góc nhìn isometric tại Cat Game cố định; vật xoay trong mô hình Blender để chi tiết trước/sau thay đổi đúng hướng. Lưới chỉ hữu ích khi chỉnh, không nên che màn chơi thường.

## Tiêu chí kiểm

- Dùng hình bàn nhận đơn để kiểm trực tiếp đường giáp tường: chân và mặt bàn không cắt tường. Kiểm tra không chỉ ô neo mà cả kích thước chiếm chỗ.
- Kiểm đủ bốn hướng khác nhau của món không đối xứng. Hướng thứ năm trở về hướng đầu. Với món 2×1, footprint sau một lần xoay là 1×2.
- Thử ô trống, ô đã có đồ, bất kỳ phần nào ngoài sàn, và ô cố định dành cho người/đường đi. Không tự di chuyển món khác khi từ chối.
- Chỉnh ở một phòng không đụng phòng khác; xác nhận mới áp dụng; hủy/đổi phòng khi đang xem trước không lưu. Tải lại kiểm vị trí đã xác nhận.
- Đối chiếu vùng bấm và hàng chờ sau khi di chuyển trạm; kiểm nhập/soạn/xuất và nút nâng cấp khi không chỉnh lưới.
- Ghi rõ phần nào chưa thử, giới hạn của bản lưu bố trí, và đồ họa nào còn ngoài phạm vi bản cập nhật.

## Cách thử

Sau màn truyện mở đầu và chế độ hướng dẫn, chọn **Bố trí** khi đang ở một phòng đã mở. Chọn món muốn sắp lại. Chạm ô hoặc kéo thả để xem trước. **Xoay 90°** đổi hướng của mô hình; **Đặt** lưu bố trí, **Hủy** bỏ bản thử. Các món chưa mua hiện mờ: di chuyển vị trí dự kiến không mua món hoặc trừ tiền. Xe và kiện đang chạy theo luồng làm việc không phải đồ đặt tự do.

Bố trí được lưu cục bộ trên trình duyệt, riêng theo phòng. Không tự đồng bộ sang thiết bị khác và không dùng bản lưu tải lên máy chủ để lưu tọa độ đồ. URL `?art=classic` giữ hình ảnh và cơ chế hiển thị gốc, không xóa các tọa độ đã lưu ở chế độ Blender.

## Đầu ra và kiểm tra

- 10 phòng đặt đồ; 73 mẫu phòng/cấp độ × 4 = 292 ảnh WebP xoay. Bộ Blender phụ gồm 28 mẫu xe, thiết bị và kiện hàng. Ba nền Trạm Drone được tách bệ cố định cũ để bệ di động không xuất hiện hai lần. Nội thất gắn liền kết cấu, HUD, cảnh truyện và một số chân dung không thuộc bộ vật phẩm đặt theo ô.
- Test độc lập dùng Chromium/WebGL trên desktop, Canvas và cảm ứng mô phỏng 390×844. Đã thử dời/xoay, ô cấm, chồng vật, hủy, đổi phòng, tải lại, đổi sang đồ họa gốc và mua/nâng cấp sau khi dời đồ; tám lượt thuê thực tế đưa Cửa Hàng và Kho Hàng từ 1 lên 5 nhân viên mà vẫn giữ bố trí qua lần tải lại.
- Kiểm hệ thống: 41.140 vị trí/hướng ứng viên, 497 trường hợp vật khác phòng và 2.480 bố trí hợp lệ giữ qua các lần tăng nhân sự. So sánh texture game với file Blender xuất và texture gốc ở 40 lựa chọn nền cho mỗi cấu hình desktop/mobile × Blender/classic.
- Chưa kiểm Safari, Firefox, điện thoại thật, đăng nhập/lưu cloud production hoặc quảng cáo thật. Xe và nhân vật đang chạy có thể che tạm một phần đồ do chiều sâu; đó không phải một ô đặt chồng lên đồ cố định.

Ca kiểm tái lập: `node tools/test-room-grid.cjs`, `python3 tools/smoke-room-grid.py` và các ca smoke Blender cũ. Xem cách đưa Chromium vào biến `CAT_CHROMIUM` tại [tài liệu Blender](BLENDER-REDESIGN.md). Xem nguồn, mô hình và lệnh render trong [GRID-KIT.md](../art/blender/GRID-KIT.md).
