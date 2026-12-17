# Đế Chế Kho Vận — Ông Trùm Kho Hàng Mèo (V5.3 Full-Stack Server Source)

Game web Phaser, backend Express và SQLite. Bản này tách các script nhúng từ ZIP V5.3. Engine đã được định dạng lại, vẫn là bundle có cả Phaser, không có source map hay mã gốc trước khi đóng gói.

## 1. Cấu trúc thư mục
- `server/index.js`: Máy chủ Express cung cấp API Đăng nhập, Lưu Cloud Save, API giờ chuẩn máy chủ (`/api/time`) và bộ lọc chống hack/cheat.
- `server/db.js` dùng `node:sqlite` và WAL, lưu tại `data/cat_warehouse.sqlite`.
- `public/index.html`: File giao diện web chính.
- `public/js/server-clock.js`: Đồng bộ giờ chuẩn từ máy chủ (`performance.now()` + `/api/time`), khóa `Date.now()` để chống đổi giờ điện thoại/máy tính.
- `public/js/auth-cloud.js` & `public/css/auth.css`: Giao diện Đăng nhập / Đăng ký / Chơi Khách & tự động đồng bộ Cloud Save mỗi 20 giây.
- `public/js/ads-config.js`: Nạp **Google AdSense H5 Games Ads**. Mã nhà xuất bản và chế độ thử lấy từ `.env` qua `/js/runtime-config.js` do máy chủ tạo, không sửa trong tệp này.
- `public/js/game-engine.js`, `game-v43-addons.js`, `game-v46-hub.js`: Mã nguồn game tách riêng thành từng module. `assets-bundle.js` chỉ còn là tệp giữ chỗ nhỏ: hình ảnh đã tách thành tệp riêng trong `public/assets/` để trình duyệt tải song song và lưu đệm.
- `public/privacy.html`, `public/about.html`, `public/licenses.html`: Các trang bắt buộc để Google duyệt AdSense. `/ads.txt` do máy chủ tạo từ `ADSENSE_PUBLISHER_ID`, không có tệp tĩnh.
- `tools/`: `npm test` chạy mọi `tools/test-*.cjs` (không cần trình duyệt), `npm run check:release` kiểm cấu hình trước khi mở công khai, `npm run sim` mô phỏng kinh tế để cân bằng số liệu.

## 2. Chạy phát triển trên máy (Development)
Yêu cầu **Node.js >= 22.13.0**. Nên dùng Node 24 hoặc mới hơn. Khi nâng cấp hãy dừng server cũ, sao lưu thư mục data và giữ nguyên .env đang dùng. Với bản cài mới chạy

```bash
npm ci
cp .env.example .env
npm run dev
```

Mở trình duyệt vào `http://localhost:3000`.

## 3. Chạy trên Server thật (Production VPS + PM2 + Nginx + HTTPS)
1. Chỉnh file `.env`:
   ```env
   NODE_ENV=production
   PORT=3000
   HOST=127.0.0.1
   JWT_SECRET=<thay bằng giá trị lấy từ openssl rand -hex 32>
   DB_PATH=./data/cat_warehouse.sqlite
   ADSENSE_PUBLISHER_ID=<mã ca-pub- của bạn>
   ADS_TEST_MODE=
   CONTACT_EMAIL=<email liên hệ hiển thị trên trang pháp lý>
   ```
   Sau đó chạy `npm run check:release`. Lệnh chỉ in tên mục đạt hay chưa đạt, không in giá trị, và thoát mã 1 khi còn thiếu.
2. Cài PM2 và khởi chạy:
   ```bash
   npm install --omit=dev
   npm install -g pm2
   pm2 start server/index.js --name cat-warehouse
   pm2 save
   pm2 startup
   ```
3. Trỏ Nginx Reverse Proxy vào `http://127.0.0.1:3000` và bật SSL miễn phí bằng Certbot (`certbot --nginx -d tenmiencuaban.com`).
   - Chuyển **mọi** đường dẫn về Node, không để Nginx tự phục vụ thư mục `public/`: `/ads.txt`, `/js/runtime-config.js` và các trang pháp lý do máy chủ tạo từ `.env`.
   - Bật HTTP/2 (`listen 443 ssl http2;`). Game tải hơn 200 tệp ảnh nhỏ, HTTP/1.1 sẽ chậm rõ ở lần tải đầu.
   - Trong khối `location` phải có `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`. Thiếu dòng này, mọi người chơi mang chung địa chỉ 127.0.0.1 và dùng chung giới hạn 30 lượt đăng nhập mỗi phút (máy chủ in cảnh báo khi gặp trường hợp này).
   - `HOST=127.0.0.1` để cổng 3000 chỉ nhận kết nối từ Nginx cùng máy. Nếu Nginx ở máy khác thì bỏ `HOST` và chặn cổng 3000 bằng tường lửa.
   - Máy chủ chỉ tin `X-Forwarded-For` do proxy cùng máy gửi. Khi có thêm lớp proxy phía trước (ví dụ Cloudflare), đặt `TRUST_PROXY` thành số lớp proxy hoặc dải địa chỉ của chúng, nếu không cả một vùng người chơi sẽ dùng chung giới hạn.
   - Bộ đếm giới hạn tần suất nằm trong bộ nhớ của từng tiến trình: chạy một tiến trình PM2 (không dùng chế độ cluster).
4. Lần khởi động đầu sau khi nâng cấp, máy chủ tự nâng cấu trúc SQLite. Sao lưu thư mục `data/` trước.

## 4. Đồng bộ và Sổ tay kho

- Server trả phiên bản qua `updatedAt` khi tải Cloud, `revision` khi đăng ký và `saveUpdatedAt` khi kiểm tra phiên. Gửi `PUT /api/save` với `{userId, baseRevision, save}` (0 khi tạo bản lưu đầu tiên). Nếu HTTP 409, dừng ghi và tải lại Cloud sau khi kiểm tra tiến độ. Khi nâng cấp, phiên cũ chưa có thông tin phiên bản sẽ yêu cầu tải Cloud. Trước khi tải, có thể xuất mã lưu. Bản trên máy được giữ trong `logistics_empire_save_v1.beforePull` trước khi thay thế.
- Server đồng bộ `savedAt` và `lastSavedAt`, kiểm tra số dư, thống kê, đội hình và thời gian của đơn đang chạy. Game vẫn mô phỏng trên client. Máy chủ chưa xác minh từng hành động hay lượt xem quảng cáo với nhà cung cấp.
- Sổ tay kho hiển thị điểm nghẽn, mục tiêu thuê quản lý trong 10 phút đầu và ước tính năng suất. Hệ số offline theo số quản lý là 0%, 20%, 35%, 50% của doanh thu bền vững; 5 phút đầu được nhân 1,5, sau đó tính đều tới giới hạn thời gian vắng mặt. Tiền đơn mới dựa vào tốc độ bền vững của kho và đội xe. Kích hoạt kỹ năng thứ hai khi kỹ năng khác còn hiệu lực được cộng 5 giây.
- Điểm danh xoay vòng 7 ngày, dùng chung trạng thái với phần thưởng cũ. Nhiệm vụ ngày và tuần đổi lúc 00:00 GMT+7, đầu tuần là thứ Hai. Mục tiêu nhiệm vụ lớn dần theo năng suất của kho và được chốt khi kỳ bắt đầu; bản lưu cũ giữ mục tiêu cố định. Chuyến tốc hành chạy từ thứ Bảy đến hết Chủ nhật. Ngày 3, 5 và 7 của vòng điểm danh tặng thêm rương. Tiến độ tính từ lúc bắt đầu kỳ trên máy, không hồi tố trước khi có sổ tay.
- Chạy `npm run analytics` sau khi khởi động server lần đầu. Báo cáo 30 ngày có đồng bộ gần nhất, chỉ tính tài khoản gửi bản lưu có sổ tay. Thời lượng lấy từ đồng hồ mô phỏng, lượt nhận thưởng ngày gồm điểm danh và nhiệm vụ ngày. Không gửi dữ liệu tới dịch vụ analytics bên ngoài.
- Khi sao lưu SQLite đang chạy, dùng công cụ backup của SQLite hoặc dừng server và sao lưu cả thư mục data để giữ các tệp WAL.

## 5. Kích hoạt Google Ads (H5 Games Ads) khi Public
1. Điền vào `.env` trên máy chủ, rồi khởi động lại:
   - `ADSENSE_PUBLISHER_ID=ca-pub-…` (mã thật của tài khoản AdSense).
   - `ADS_TEST_MODE=1` khi muốn thử trên web thật trước khi mở công khai; để trống khi phát hành.
   - `CONTACT_EMAIL=…` để các trang pháp lý hiện địa chỉ liên hệ.
2. Không sửa `public/js/ads-config.js` và không tạo `public/ads.txt`. Máy chủ tự tạo `/ads.txt` và `/js/runtime-config.js` từ `.env`.
3. Trên `localhost`, `127.0.0.1` và tên miền `.test` game luôn dùng quảng cáo giả hoặc chế độ thử của Google, không tạo lượt hiển thị thật.
4. Người chơi ở EEA, Anh và Thuỵ Sĩ cần hộp thoại xin đồng ý: bật **Privacy & messaging** trong AdSense và tạo thông báo GDPR. Game chưa tự hiển thị hộp thoại này.
5. Trước khi mở công khai, điền nguồn và giấy phép hình ảnh, âm thanh vào `public/licenses.html` (mục có `data-todo="asset-credits"`), rồi chạy `npm run check:release` và `npm test`.
