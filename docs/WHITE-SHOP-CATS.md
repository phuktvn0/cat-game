# Mèo trắng Cửa Hàng

Hai tư thế dùng chung góc camera và điểm đặt chân: đứng chào với máy quét và ôm kiện. Các mèo ở quầy, mèo chở hàng và nhân viên phụ chỉ tại Cửa Hàng dùng hai hình mới. Tài nguyên dùng chung cat-carry, cat-scan và cat-gift vẫn nguyên vẹn. Khách, phòng khác, kinh tế, bản lưu và chế độ ?art=classic giữ nguyên.

Sửa hai cảnh shop-white-idle.blend hoặc shop-white-carry.blend trong art/blender. Dựng và xuất lại cả hai cùng lúc:

    blender -b -t 4 --python-exit-code 1 -P art/blender/build_crew.py -- /tmp/cat-shop-renders --shop-white
    python3 tools/export-shop-cats.py /tmp/cat-shop-renders

## v0.3.3: lông trắng sáng trong game

Chỉ vật liệu lông và lông má/bàn chân có thêm phần sáng cho tia camera.
Ánh sáng này không hắt lên đồng phục, mũ hoặc kiện hàng. Giữ AgX, bóng tự nhiên,
hai tư thế và điểm đặt chân. Không sửa logic game hay chế độ cổ điển.
