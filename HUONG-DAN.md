# Hội Tết – webgame chơi chung (7 trò)

## Chạy tại nhà (mọi người cùng Wi-Fi)
1. Cài Node.js bản LTS từ nodejs.org
2. Mở cửa sổ lệnh trong thư mục này, gõ:
       npm install
       npm start
3. Máy tính mở http://localhost:3000. Điện thoại mở địa chỉ "http://192.168.x.x:3000" in ra trên màn hình.
   Nếu Windows hỏi tường lửa, chọn cho phép.

## Đưa lên Cloudflare (nên dùng)
Lần đầu:
1. Vào github.com, tạo kho mới (ví dụ `hoi-tet-cf`). Nên dùng kho mới để bản Render cũ vẫn giữ nguyên làm dự phòng.
2. Giải nén `hoi-tet.zip`, mở thư mục `tet`. Trong kho: Add file > Upload files, kéo **toàn bộ nội dung bên trong** thư mục đó vào > Commit changes.
   Sau khi tải xong, ở trang đầu của kho phải thấy ngay `wrangler.jsonc`, `package.json`, `public`, `lib`, `worker`, `games`.
3. Vào dash.cloudflare.com > Workers & Pages > Create application > Import a repository (kết nối GitHub), chọn kho vừa tạo.
4. Điền:
   - Project name: `hoi-tet` (phải đúng tên này, trùng với tên trong wrangler.jsonc)
   - Build command: để trống
   - Deploy command: `npx wrangler deploy`
5. Bấm Deploy, chờ báo thành công. Địa chỉ game có dạng `https://hoi-tet.<tên-tài-khoản>.workers.dev`.
   Giao diện Cloudflare thỉnh thoảng đổi chữ trên nút; nếu khác mô tả, chụp màn hình gửi lại.

Cập nhật bản mới: tải tệp mới đè lên kho GitHub, Cloudflare tự triển khai lại. Người chơi tải lại trang; phòng và thỏi vàng vẫn còn.

### Kiểm tra sau khi đưa lên (làm trên điện thoại thật)
1. Tạo phòng, cho 2–3 máy vào bằng mã QR.
2. Chơi một ván lô tô, nghe giọng gọi số.
3. Đang chơi thì tắt màn hình 1 phút rồi mở lại: vẫn đúng ghế, đúng bài.
4. Thử nút ✨ (giảm hiệu ứng) trên máy yếu nhất.

### Gói Free của Cloudflare
- Mỗi phòng tự "ngủ" khi không ai thao tác; thức lại ngay khi có người bấm.
- Có hạn mức mỗi ngày (số yêu cầu, thời gian chạy, số lần ghi). Vượt hạn mức thì game báo lỗi đến hôm sau. Chơi trong gia đình, bạn bè thường không chạm tới; xem mức đã dùng trong trang quản trị.
- Phòng không ai vào 14 ngày sẽ tự xoá.

## Đưa lên Render (cách cũ, vẫn chạy được)
Build command: `npm install` · Start command: `npm start`. Trên Render, khởi động lại là mất phòng và thỏi vàng.

## Nguồn
- Hình 3D: Fluent Emoji của Microsoft (MIT).
- Nhạc xuân: giai điệu gốc soạn riêng cho game, tạo bằng tools/nhac.py.
- Giọng gọi số tạo bằng Piper, mô hình vi_VN-vais1000-medium (bộ dữ liệu VAIS-1000, giấy phép CC BY 4.0).
- Mã QR: qrcode-generator của Kazuhiko Arase (MIT).
- Bàn cờ cá ngựa, 4 linh vật, bàn và đá ô ăn quan lấy từ ảnh bạn gửi.

## Lưu ý
- Trên Cloudflare phòng và thỏi vàng được lưu lại. Khi chạy tại nhà bằng `npm start` thì tắt máy chủ là mất.
- Ảnh nền riêng: đặt tệp `public/bg.jpg` (dùng ảnh bạn có quyền sử dụng).
- thỏi vàng chỉ để giải trí, không quy đổi tiền.

## Luật đã chọn (chỗ bạn chưa ghi rõ)
- Lô tô: hệ thống tự khoanh số và tự báo kinh khi đủ 5 số một hàng; kinh trùng thì chia hũ. Giá mỗi vé = mức cược.
- Cá ngựa: "chân chuồng ×2" = đá ngựa đang ở 2 ô cuối vòng của nó thì người bị đá mất gấp đôi.
- Xì dách: xì bàng > xì dách > ngũ linh > điểm; xì bàng ăn gấp đôi.
- Bầu cua: nhà cái là hệ thống, chủ phòng bấm lắc.
- Bài Màu: luật kiểu Uno; không đỡ +2/+4 (chỉ cộng dồn khi một người hạ nhiều lá cùng lúc).
- Ô ăn quan: quan = 10 điểm, không áp dụng "quan non".

## Thay đổi ở bản 6
- Đổi Lá vàng thành thỏi vàng, vốn vào phòng 1.000.000. Số vàng được phép âm ở Tiến lên, Xì dách, Cá ngựa, Bài Màu, Ô ăn quan; Lô tô và Bầu Cua vẫn phải đủ vàng mới đặt được.
- Phòng cũ được cộng thêm 900.000 cho mỗi người.
- Chủ phòng bấm ✕ cạnh tên để xoá người đang vắng (khi người đó không trong ván). Vào lại đúng tên thì nhận lại số vàng.
- Rời phòng giữa ván: được xoá khi ván đó kết thúc.
- "Đặt lại vàng" chỉ dùng được khi không có ván nào đang chơi, và xoá luôn tiền đang đặt ở Bầu Cua.

## Thay đổi ở bản 5: Bầu Cua Neon
- Bàn neon riêng cho Bầu Cua, 6 linh vật lấy từ ảnh bạn gửi.
- Chip 1k, 5k, 10k, 20k, Tất tay (có hỏi lại), nút Hoàn tác, x2.
- Chủ phòng bấm LẮC NGAY rồi kéo lồng kính để nặn, hoặc bấm MỞ BÁT; để yên 8 giây thì tự mở. Máy chủ chỉ gửi viên nào đã lộ.
- Ô viền vàng là ô đông người đặt nhất; lịch sử 10 ván chỉ để xem cho vui.

## Thay đổi ở bản 4
- Chạy trên Cloudflare; lưu phòng, tự nối lại khi tắt màn hình hay rớt mạng.
- Sảnh mới: nền trống đồng, hoa mai, hoa đào; hình riêng cho 7 trò; thẻ game ghi trạng thái và nút vào bàn.
- Nút "Chơi ván nữa" (mọi người trong bàn bấm đủ thì tự bắt đầu), tóm tắt luật tại bàn.
- Nút ✨ giảm hiệu ứng. Lô tô số lăn rồi mới lộ. Chữ lớn khi tới trắng, chặt, xì dách, xì bàng, ngũ linh.
- Lì xì hiện cho cả phòng, câu chúc nhanh trong trò chuyện.
- Huy hiệu: 💰 Đại gia đầu xuân, 🃏 Thần bài (thắng nhiều ván bài nhất), 🧧 Lộc phát (nhận lì xì nhiều nhất).

## Thay đổi ở bản 3
- Tiến lên theo tài liệu "Điều chỉnh TLMN": chặt heo/hàng, chặt chồng, thối, cóng, tới trắng, nút Cách chơi. Chủ phòng chỉnh được mức phạt.
- Mức đã chọn (tài liệu để tuỳ cấu hình): heo đen 1×, heo đỏ 2×, 3 đôi thông 3×, tứ quý 4×, 4 đôi thông 6×, cóng 3× mức cược. Tiền thối/cóng trả cho người Nhất.
- Xì dách bàn tròn, mỗi lượt 30 giây. Uno hạ cùng lúc lá giống nhau, hô UNO khi còn 2 lá, mỗi lượt 30 giây.
- Nút 🎵 bật/tắt nhạc, 🔊 bật/tắt tiếng.

## Thay đổi ở bản 2
- Cá ngựa 56 ô. Tiến lên: mỗi lượt 20 giây, hết giờ là bỏ lượt; nếu đang cầm cái thì cái chuyển sang người kế.
- iPhone: nếu không nghe tiếng, chạm vào màn hình một lần, kiểm tra nút 🔊 và công tắc im lặng.

## Kiểm thử
    npm run dev                 (giả lập Cloudflare trên máy, http://localhost:8787)
    node test/tai.js            (20 người; đặt URL=ws://127.0.0.1:8787)
    node test/rules.js
    node test/phong.js
    RATE=1000000 npm start      (cửa sổ 1)
    node test/bots.js           (cửa sổ 2)
