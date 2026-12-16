# Cat Game Blender v0.3: đường khách tới bàn

- Lưới Cửa Hàng dùng đường đi 4 phía. Tường, thiết bị đã lắp và vùng đứng của nhân viên là vật cản; mô hình mờ chưa mua không chặn. Lối cửa giữ riêng, dùng để vào và ra.
- Mỗi bàn đang hoạt động có một ô phục vụ ở ngay mặt trước. Sau khi di chuyển/xoay hoặc mua/nâng cấp, bản đồ được tính lại. Bàn có ô trước mặt trống nhưng không thông với cửa cũng bị loại. Đường ngắn hơn được ưu tiên khi chia khách vào các bàn rảnh; khách đã được phân vào bàn còn tới được thì giữ bàn đó. Khách dư đứng chờ ở các ô có đường đi.
- Sau phần hướng dẫn, nếu khách đầu hàng chưa đứng vào đúng ô phục vụ hoặc không còn bàn có đường đi thì nút Nhập không tính đơn của người đó. Người quản lý kho cũng chờ. Khi được nhận, khách quay về cửa theo các ô trống; nếu hết kiên nhẫn, game vẫn dùng quy tắc bỏ hàng chờ sẵn có.
- Giữ giá, cấu trúc và tài khoản/bản lưu cũ. Bố trí mặc định chưa lưu của các bàn bổ sung được cập nhật để đủ 5 bàn vẫn thông; vị trí do người chơi xác nhận không được ghi đè. Classic và tính toán offline giữ hành vi cũ. Bài hướng dẫn không bắt chờ hoạt cảnh, để giữ nhịp nhập 20 kiện như trước.
- Đường đi né đồ cố định, không mô phỏng va chạm thân thể giữa mèo đang đi. Nếu người chơi vừa đổi bố trí khiến khách bị kẹt giữa phòng, hình khách có thể bắt đầu lại từ cửa để tránh đi xuyên đồ.

## Kiểm

```sh
node tools/test-customer-routing.cjs
CAT_CHROMIUM=/path/to/chromium python3 tools/smoke-customer-routing.py
CAT_CHROMIUM=/path/to/chromium python3 tools/smoke-blender-gameplay.py
```

Bài smoke dùng hồ sơ trình duyệt và SQLite tạm. Ca phức tạp nạp bố trí hợp lệ cố định trong hồ sơ đó: bàn số 1 có ô phía trước trống nhưng không tiếp cận, sau đó mở thêm bàn số 2 và theo dõi khách vào đúng ô phục vụ, giao kiện, rồi ra cửa.

## v0.3.1: khóa lưu bố trí chặn đường

Cửa Hàng chỉ lưu khi khách đi được từ cửa tới **mặt trước của từng bàn đang hoạt động**. Chỉ cần một bàn mất lối là nút **Đặt** bị khóa, dù bàn khác vẫn thông. Ô trước bàn bị đánh dấu đỏ; thông báo chỉ số bàn phải sửa. Luật áp dụng cả khi chặn bằng món đồ đã lắp, như cân hoặc kệ. Các bóng mờ chưa mua chưa chiếm đường trong mô phỏng.

Vị trí đang thử vẫn sửa được để khôi phục lối; **Hủy** không ghi đè bố trí cũ. Không tự đổi vị trí từ bản lưu cũ; nếu bản cũ đang chắn, mở Bố trí, chừa lối rồi lưu. Việc chọn bàn khi chơi vẫn dùng quy tắc v0.3, và các phòng khác không bị ràng buộc bởi đường khách.
