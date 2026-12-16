# Parcel & Paw · Bộ đồ vật và phương tiện

## Chỉnh mẫu gốc

- Mở `Parcel-Furniture.blend` bằng Blender 4.3.2, chọn scene có tên của vật và cấp mong muốn. Mặc định là `st-counter-1`. Chuyển giữa bốn frame 1, 2, 3, 4 để xem bốn hướng. Camera và nguồn sáng cố định; đối tượng cha **Pivot · quarter turns** xoay toàn bộ hình học đúng 90° mỗi bước, không lật hay xoay ảnh phẳng.
- 73 scene = 22 loại vật phẩm nâng cấp × 3 cấp + quầy nhận đơn và bàn soạn × 3 cấp + một xe đẩy hành lý sân bay. Không nhân số mẫu 3D với số góc nhìn.
- Mỗi ảnh RGBA 256×256 có điểm neo giữa đáy **(128, 192)**, vẽ ở 128×128 pixel thiết kế. Trên sàn của nền 760×744, gốc tại khoảng (380, 482), một bước theo đường chéo lần lượt là (+36,76; +22,3) và (−36,76; +22,3). Không cắt viền trong suốt khi xuất. Mặt trước của góc 0 hướng xuống trái; tiếp đến xuống phải, lên phải, lên trái.
- `counter`, `bench`, `airport_cart`, `in_gate`, `in_rack`, `sort_table`, `disp_ramp`, `disp_dock`, `lounge_bar`, `lounge_sofa`, `garage_lift`, `cold_cryo`, `cust_desk`, `pwr_gen`, `drone_pad` chiếm 2×1 ô hoặc 1×2 sau khi xoay. Các vật còn lại chiếm 1×1. Tính kích thước bằng toàn bộ đỉnh hình học, cả chân, mặt bàn, tay kéo. Đơn vị là một mét mỗi ô.
- `Parcel-Traffic.blend` gồm **28** scene riêng: 9 hình kiện, 11 phương tiện, 8 thiết bị. Các đối tượng chạy theo mô phỏng kho hoặc chuyển đổi theo cấp thiết bị, không phải đồ trang trí đặt lên lưới. Giữ nguyên kích thước và khóa texture cũ để game tiếp tục điều khiển.
- Trong `Parcel-and-Paw.blend`, 3 scene drone hub bỏ bệ hạ cánh cũ khỏi sàn. Chỉ `item-drone_pad` tạo bệ trong phòng. Tường, lối vào, kết cấu cố định và đồ nền như kệ âm, máy bay đỗ, ghế liền vách không thuộc các ô nâng cấp độc lập.

## Dựng và kiểm tra lại

Từ thư mục gốc repo, cần Blender 4.3.2, Python 3 cùng Pillow có hỗ trợ WebP, NumPy và SciPy. Render CPU; các file PNG tạm nằm trong `art-work/` (không commit). Lệnh dựng lại sẽ thay file .blend cùng tên, vì thế hãy giữ riêng các chỉnh sửa bằng tay nếu chưa đưa vào script.

```sh
blender -b --factory-startup -t 4 --python-exit-code 1 -P art/blender/build_props.py -- --save
python3 art/blender/pack_props.py
blender -b art/blender/Parcel-Furniture.blend --python-exit-code 1 -P art/blender/check_props.py
blender -b --factory-startup -t 4 --python-exit-code 1 -P art/blender/build_transport.py -- --save
python3 art/blender/pack_transport.py
blender -b art/blender/Parcel-Traffic.blend --python-exit-code 1 -P art/blender/check_transport.py
python3 tools/index-blender-art.py
```

Muốn thử riêng quầy thì thay `--save` bằng `--only=counter` rồi chạy `python3 art/blender/pack_props.py --partial`. Không dùng `--save` cho lần dựng riêng lẻ để tránh ghi đè cả bộ. Sửa `depot.py` khi thay đổi vật liệu, camera, đèn chung hoặc nền. Dựng lại bộ nền theo hướng dẫn tại `docs/BLENDER-REDESIGN.md`.

## Đọc kết quả

- `check_props.py` mở tệp Blender đã lưu, duyệt 73 scene × 4 frame và kiểm trực tiếp hình học qua dependency graph: hướng, khoảng trống tới mép ô, độ cao chân, camera, điểm neo và tên tệp. Đây chưa phải kiểm chuyển động nhân viên và va chạm với các vùng chặn trong game.
- `pack_props.py` kiểm 292 ảnh giải mã được, alpha & kích thước hợp lệ, không cắt sát viền, bốn hướng không cho pixel trùng hệt nhau. Đường dẫn `public/art/blender-props/<khóa>-<hướng>.webp` dành riêng cho lưới, không thuộc bộ override texture cũ.
- `check_transport.py` kiểm file nguồn, camera, texture và đủ cảnh. `tools/index-blender-art.py` tạo registry từ 31 nền, 4 mèo và 28 đối tượng vận chuyển; các ảnh đều khớp kích thước của game gốc.
