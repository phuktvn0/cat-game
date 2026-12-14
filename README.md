# Đế Chế Kho Vận — Ông Trùm Kho Hàng Mèo (V5.3 Full-Stack Server Source)

Game web Phaser, backend Express và SQLite. Bản này tách các script nhúng từ ZIP V5.3. Engine đã được định dạng lại, vẫn là bundle có cả Phaser, không có source map hay mã gốc trước khi đóng gói.

## 1. Cấu trúc thư mục
- `server/index.js`: Máy chủ Express cung cấp API Đăng nhập, Lưu Cloud Save, API giờ chuẩn máy chủ (`/api/time`) và bộ lọc chống hack/cheat.
- `server/db.js` dùng `node:sqlite` và WAL, lưu tại `data/cat_warehouse.sqlite`.
- `public/index.html`: File giao diện web chính.
- `public/js/server-clock.js`: Đồng bộ giờ chuẩn từ máy chủ (`performance.now()` + `/api/time`), khóa `Date.now()` để chống đổi giờ điện thoại/máy tính.
- `public/js/auth-cloud.js` & `public/css/auth.css`: Giao diện Đăng nhập / Đăng ký / Chơi Khách & tự động đồng bộ Cloud Save mỗi 20 giây.
- `public/js/ads-config.js`: Cấu hình **Google AdSense H5 Games Ads** (`window.CAT_ADS_CONFIG`).
- `public/js/game-engine.js`, `assets-bundle.js`, `game-v43-addons.js`, `game-v46-hub.js`: Mã nguồn game tách riêng thành từng module.
- `public/privacy.html`, `public/about.html`, `public/ads.txt`: Các trang bắt buộc để Google duyệt AdSense.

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
   JWT_SECRET=<thay bằng giá trị lấy từ openssl rand -hex 32>
   DB_PATH=./data/cat_warehouse.sqlite
   ```
2. Cài PM2 và khởi chạy:
   ```bash
   npm install --omit=dev
   npm install -g pm2
   pm2 start server/index.js --name cat-warehouse
   pm2 save
   pm2 startup
   ```
3. Trỏ Nginx Reverse Proxy vào `http://127.0.0.1:3000` và bật SSL miễn phí bằng Certbot (`certbot --nginx -d tenmiencuaban.com`).

## 4. Đồng bộ và Sổ tay kho

- Server trả phiên bản qua `updatedAt` khi tải Cloud, `revision` khi đăng ký và `saveUpdatedAt` khi kiểm tra phiên. Gửi `PUT /api/save` với `{userId, baseRevision, save}` (0 khi tạo bản lưu đầu tiên). Nếu HTTP 409, dừng ghi và tải lại Cloud sau khi kiểm tra tiến độ. Khi nâng cấp, phiên cũ chưa có thông tin phiên bản sẽ yêu cầu tải Cloud. Trước khi tải, có thể xuất mã lưu. Bản trên máy được giữ trong `logistics_empire_save_v1.beforePull` trước khi thay thế.
- Server đồng bộ `savedAt` và `lastSavedAt`, kiểm tra số dư, thống kê, đội hình và thời gian của đơn đang chạy. Game vẫn mô phỏng trên client. Máy chủ chưa xác minh từng hành động hay lượt xem quảng cáo với nhà cung cấp.
- Sổ tay kho hiển thị điểm nghẽn, mục tiêu thuê quản lý trong 10 phút đầu và ước tính năng suất. Hệ số offline theo số quản lý là 0%, 18%, 45%, 75%. Tiền đơn mới dựa vào tốc độ bền vững của kho và đội xe. Kích hoạt kỹ năng thứ hai khi kỹ năng khác còn hiệu lực được cộng 5 giây.
- Điểm danh xoay vòng 7 ngày, dùng chung trạng thái với phần thưởng cũ. Nhiệm vụ ngày và tuần đổi lúc 00:00 GMT+7, đầu tuần là thứ Hai. Chuyến tốc hành từ thứ Bảy đến hết Chủ nhật yêu cầu giao 80 kiện. Tiến độ tính từ lúc bắt đầu kỳ trên máy, không hồi tố trước khi có sổ tay.
- Chạy `npm run analytics` sau khi khởi động server lần đầu. Báo cáo 30 ngày có đồng bộ gần nhất, chỉ tính tài khoản gửi bản lưu có sổ tay. Thời lượng lấy từ đồng hồ mô phỏng, lượt nhận thưởng ngày gồm điểm danh và nhiệm vụ ngày. Không gửi dữ liệu tới dịch vụ analytics bên ngoài.
- Khi sao lưu SQLite đang chạy, dùng công cụ backup của SQLite hoặc dừng server và sao lưu cả thư mục data để giữ các tệp WAL.

## 5. Kích hoạt Google Ads (H5 Games Ads) khi Public
1. Điền mã Publisher ID vào `public/ads.txt`.
2. Mở `public/js/ads-config.js`, sửa `window.CAT_ADS_CONFIG`:
   - Điền `publisherId: "ca-pub-XXXXXXXXXXXXXXXX"`.
   - Đổi `testMode: false`.
   - Khi test trên web thật trước khi mở công khai, giữ `adBreakTestParam: true`; sau khi kiểm tra nút **▶ -1 GIỜ (QC)** chạy tốt, đổi `adBreakTestParam: false`.
