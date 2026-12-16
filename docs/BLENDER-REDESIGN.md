# Cat Game · Thiết kế lại đồ họa bằng Blender

Nhánh `redesign/blender-art`, từ phiên bản V5.3 (`5513a6d`). Đây là nhánh đồ họa, không thay gameplay, kinh tế, kích thước vùng chạm, schema save, API, quảng cáo hay cách triển khai server.

## Bản đồ dự án

| Lớp | Nằm ở đâu | Phạm vi |
| --- | --- | --- |
| Game | `public/js/game-engine.js` | Phaser 4 đóng gói cùng engine, không có source map. Khởi động, mở đầu, hướng dẫn, mô phỏng kho, camera, HUD, nâng cấp, chuyển khu và hiệu ứng. |
| Luồng chính | GameScene | Khách → Nhập → Soạn → Xuất → Giao, có hàng đợi, nhân sự tự động, nâng thiết bị, phương tiện, sức hút, điện và năng suất offline. |
| Phòng | GameScene và bộ art | Cửa Hàng (inbound), Kho Hàng (sorting), xuất hàng (dispatch), Trạm Điện và sáu khu phụ: lounge, garage, kho lạnh, drone hub, hải quan, sân bay. 10 loại × 3 cấp, cộng trạng thái đang xây/khóa. |
| Tiến trình | Engine, `game-v43-addons.js`, `game-v46-hub.js` | Mở khu, bản đồ, hợp đồng, kỹ năng, phần thưởng, bộ sưu tập, nâng cấp đối tác và hệ thống phụ. |
| Sổ tay | `journal.js`, `journal.css` | Phân tích điểm nghẽn, điểm danh, nhiệm vụ, chỉ tiêu cuối tuần; có đường dẫn thẻ mèo riêng. |
| Ảnh | `assets-bundle.js`, `cat-cards-art/`, addon | 202 ảnh nhúng gồm nền phòng, mèo nhân viên/khách, kiện hàng, phương tiện, máy móc, biểu tượng, bản đồ và cảnh truyện; thẻ mèo và một số art riêng của hub không nằm trong danh sách 202. |
| Tài khoản & bản lưu | `auth-cloud.js`, `server-clock.js`, `server/` | Express + SQLite (Node ≥22.13), đăng nhập, bản lưu revision, giờ máy chủ và analytics nội bộ. Mô phỏng chạy bên client, không phải game mô phỏng server. |
| Quảng cáo & trang tĩnh | `ads-config.js`, `ads.txt`, `about.html`, `privacy.html` | Giữ nguyên cấu hình Ads/đường dẫn. Không bật Ads live trong kiểm thử đồ họa. |

## Hướng hình ảnh

Kho mô hình thu nhỏ: nền kem ấm, gạch đất nung, khung kim loại xanh ngọc. Ánh sáng ấm từ trên trái; mỗi loại phòng có một bảng màu và một vật thể nhận diện. Giữ sàn thao tác thoáng, mép phòng rõ khi cuộn. Mèo vẫn đội mũ bảo hộ, nhưng hình khối mềm, đồng nhất màu với các trạm. Không vẽ chữ, số, nhân viên hay thiết bị nâng cấp động vào ảnh nền.

Dùng Blender để dựng và chiếu vật liệu/ánh sáng; **xuất WebP trong suốt** cho Phaser thay vì đưa WebGL 3D thời gian thực vào game. Giữ các lớp tương tác, trạng thái và chuyển động đang có; web không cần cài Blender để chạy. Kích thước nền phòng là 760×744, neo góc trên trái. Giữ mặt sàn ở vùng có các lớp tương tác; tọa độ trạm, hàng chờ và nút vẫn do engine quyết định. `?art=classic` tắt lớp ảnh mới để đối chiếu, không tạo bản lưu khác.

## Trình tự làm tiếp

1. **Các phòng và mèo đầu ca:** khóa camera, kích thước, vùng đứng và màu; xuất WebP; mở bằng Chromium và thực hiện luồng nhập/soạn/xuất. Xác nhận mở các tệp .blend và ảnh thực sự đã được Phaser dùng, không chỉ HTTP 200.
2. **Đồ vật động và khu phụ:** hoàn thiện máy quét, bàn, băng chuyền, xe và kiện hàng theo kích thước cũ; thử mọi cấp phòng và đường di chuyển. Đo chi phí tải/giải mã trên điện thoại phổ thông; đặt giới hạn ảnh runtime theo bản gốc.
3. **Thẻ, truyện, bản đồ, HUD:** tái thiết kế hình ảnh có cùng màu và phong cách; giữ tên, bố cục điều khiển và độ đọc của chỉ số. Thay cả hai đường nạp thẻ nếu chúng vẫn được sử dụng. Cảnh truyện cần storyboard riêng, không đưa ảnh nền kho làm ảnh minh họa truyện.
4. **Kiểm hồi quy và chốt release:** so sánh bản cũ/mới bằng cùng bản lưu thử, mốc cấp phòng, vùng chạm âm tính, language VI/EN, màn hình nhỏ/lớn; kiểm phần không thay đổi (bản lưu, hành vi ads) bằng môi trường thử riêng.

## Chạy và tái tạo

```bash
npm ci
npm start
```

Mở `http://localhost:3000/`; thêm `?art=classic` để so bản gốc. Khi thử trên máy đã có save cá nhân và không muốn ghi vào đó, dùng cửa sổ riêng và cơ sở dữ liệu thử.

Script tạo mèo (Blender 4.3.2, hệ điều hành Linux; Pillow dùng ở bước xuất/kiểm ảnh):
```bash
blender -b -t 3 --python-exit-code 1 -P art/blender/build_crew.py -- /tmp/cat-crew
python tools/export-crew-webp.py /tmp/cat-crew
python tools/index-blender-art.py
```

Registry sinh bằng `tools/index-blender-art.py` và chỉ nhận WebP RGBA khớp kích thước của ảnh gốc. Giữ nguyên bundle cũ để các ảnh chưa chuyển vẫn hiển thị và có thể đối chiếu. Mọi file runtime phải nằm trong manifest và cùng commit với ảnh tương ứng. Không đặt file .blend trong `public/`.

Kiểm thử ở Chromium với Python Playwright (`pip install playwright`; `playwright install chromium`). Hai bài tự chạy Node với SQLite tạm:

```bash
python tools/smoke-blender-art.py
python tools/smoke-blender-gameplay.py
```

Bài đầu đối chiếu pixel texture runtime với WebP và các mốc đổi nền phòng. Bài hai kiểm tra thao tác chuột/chạm, lướt tầng, lô hàng đầu và khả năng tải lại cùng save khi đổi theme. Có thể chỉ định Chromium sẵn có qua `CAT_CHROMIUM`. Các bài này không xác minh SDK quảng cáo thật hay bản lưu có tài khoản trên máy chủ production.

Các tệp Blender mới được dựng từ hình khối và vật liệu tự tạo. Không tải model, texture hay ảnh từ kho bên ngoài. Ảnh gốc trong repo dùng làm tham chiếu kỹ thuật về góc nhìn, kích thước và vùng tương tác, được giữ nguyên để so sánh.

Tái xuất toàn bộ cảnh phòng từ nguồn: tạo thư mục làm việc riêng rồi chép `art/blender/depot.py` và `art/blender/pack.py` vào đó. Chạy script Blender trước, rồi chạy `python pack.py` (cần Pillow, NumPy và SciPy). Chép các WebP kết quả từ `exports/` vào `public/assets/blender-redesign/halls/` và chạy lại lệnh tạo registry. Có thể mở trực tiếp file .blend và chọn một scene để chỉnh; giữ đúng camera và kích thước 760×744. Renderer chạy CPU, không bắt buộc GPU. Mức mẫu tham khảo cho phát triển là 24–32; lọc nhiễu màu không làm thay đổi alpha.

Ví dụ tạo bộ cảnh chung (chạy tại thư mục làm việc riêng):

```bash
blender -b --factory-startup -t 6 --python-exit-code 1 -P depot.py -- --samples=32 --save
python pack.py
```

Nếu chỉ cần một phòng/cấp, đặt tên phòng và ví dụ `--level=1` sau dấu `--`. File `Parcel-and-Paw.blend` trong nhánh đã chứa các scene riêng. Đây là cột mốc nền phòng và bốn mẫu mèo đầu: xe, bàn tương tác, một số nhân viên phụ, icon, thẻ và HUD cũ vẫn tồn tại trong game ở cột mốc này.
