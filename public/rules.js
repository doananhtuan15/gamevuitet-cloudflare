'use strict';
/* Nội dung nút "Cách chơi" */
const mini = list => `<span class="minicards">${list.split(' ').map(x => `<i class="${/[♦♥]/.test(x) ? 'red' : ''}">${x}</i>`).join('')}</span>`;
const ul = items => `<ul>${items.map(x => `<li>${x}</li>`).join('')}</ul>`;
// Tóm tắt 3–4 dòng hiện ngay tại bàn
const QUICK = {
  loto: ['Chọn 1–2 vé rồi bấm Sẵn sàng.', 'Số 1–90 được gọi, vé tự khoanh.', 'Đủ 5 số một hàng ngang là KINH, ăn cả hũ.'],
  cangua: ['Cặp đôi hoặc 1–6 để xuất chuồng và được tung thêm.', 'Đi theo tổng 2 xúc xắc; tới đúng ô địch thì đá.', 'Đưa 4 ngựa lên ô 6-5-4-3 là thắng.'],
  tienlen: ['Đánh hết 13 lá trước là Nhất.', '2 lớn nhất; chất ♥ > ♦ > ♣ > ♠.', 'Chặn bằng bộ cùng loại lớn hơn; hàng mới chặt được heo.', 'Mỗi lượt 20 giây.'],
  xidach: ['Con đủ 16, cái đủ 15 mới được dằn.', 'Xì bàng > Xì dách > Ngũ linh > điểm thường.', 'Trên 21 là quắc.'],
  baucua: ['Chọn chip rồi chạm linh vật để đặt.', 'Chủ phòng lắc và nặn bát.', 'Mỗi mặt trúng được trả 1 lần cược.'],
  mau: ['Đánh lá cùng màu, cùng số hoặc lá đổi màu.', 'Còn 2 lá nhớ bấm HÔ UNO.', 'Hết bài trước là thắng.'],
  oanquan: ['Chọn một ô bên mình rồi chọn hướng rải.', 'Sau ô trống có quân thì được ăn.', 'Quan = 10 điểm; hết quan thì đếm điểm.'],
};
const HELP = {
  tienlen(cfg) {
    const k = cfg.stake * ({ off: 0, std: 1, x2: 2 })[cfg.penalty], m = n => (n * k).toLocaleString('vi-VN');
    return `<h4>Tóm tắt 30 giây</h4>${ul(['Đánh hết 13 lá trước là Nhất.', 'Số: 2 (heo) > A > K > Q > J > 10 > … > 3.', 'Chất: ♥ > ♦ > ♣ > ♠.', 'Chặn bằng bộ <b>cùng loại, cùng số lá</b> và lớn hơn.', 'Mỗi lượt 20 giây, hết giờ là bỏ lượt.', 'Ván đầu người giữ 3♠ (hoặc lá nhỏ nhất) đi trước; ván sau người thắng đi trước.'])}
    <h4>Các bộ bài</h4><table>
    <tr><th>Rác</th><td>${mini('7♠')}</td></tr><tr><th>Đôi</th><td>${mini('9♣ 9♥')}</td></tr><tr><th>Sám cô</th><td>${mini('J♠ J♦ J♥')}</td></tr>
    <tr><th>Sảnh (từ 3 lá, không có heo)</th><td>${mini('Q♠ K♦ A♥')}</td></tr><tr><th>Đôi thông (từ 3 đôi)</th><td>${mini('3♠ 3♦ 4♣ 4♥ 5♠ 5♦')}</td></tr><tr><th>Tứ quý</th><td>${mini('8♠ 8♣ 8♦ 8♥')}</td></tr></table>
    <h4>Chặt</h4>${ul(['3 đôi thông: chặt 1 heo, hoặc 3 đôi thông nhỏ hơn.', 'Tứ quý: chặt 1 heo, đôi heo, 3 đôi thông, tứ quý nhỏ hơn.', '4 đôi thông: chặt 1 heo, đôi heo, 3 đôi thông, tứ quý, 4 đôi thông nhỏ hơn.', 'Chặt chồng: người bị chặt sau cùng đền cả chuỗi.', cfg.freeChop ? 'Phòng này: đôi thông được chặt heo dù đã bỏ lượt.' : 'Phải còn trong vòng mới được chặt.'])}
    <h4>Thưởng phạt của phòng (cược ${cfg.stake.toLocaleString('vi-VN')})</h4><table>
    <tr><th>Thứ hạng</th><td>${cfg.endAtFirst ? 'Mỗi người thua trả 1× cho Nhất' : 'Bét trả Nhất 2× (bàn 2 người: 1×); 4 người thì Ba trả Nhì 1×'}</td></tr>
    <tr><th>Heo đen / đỏ (chặt hoặc thối)</th><td>${m(1)} / ${m(2)}</td></tr><tr><th>3 đôi thông</th><td>${m(3)}</td></tr><tr><th>Tứ quý</th><td>${m(4)}</td></tr><tr><th>4 đôi thông</th><td>${m(6)}</td></tr>
    <tr><th>Cóng (chưa đánh được lá nào)</th><td>${m(3)} + thối, xếp cuối</td></tr><tr><th>Tới trắng</th><td>${cfg.white ? 'Sảnh rồng, tứ quý heo, 6 đôi, 5 đôi thông: mỗi người trả 3×' : 'Đang tắt'}</td></tr></table>
    <h4>Xếp bài lẹ</h4>${ul(['4 kiểu xếp một chạm, hoặc kéo thả từng lá.', '“Gom lá chọn” đưa các lá đang chọn về bên trái.', 'Đang phải chặn đôi, sám, sảnh: chạm 1 lá sẽ nhấc cả bộ.', '💡 Gợi ý: bấm nhiều lần để xem các cách chặn.'])}`;
  },
  loto: () => ul(['Chọn tối đa 2 vé, bấm Sẵn sàng, chủ phòng bấm Bắt đầu.', 'Số được gọi ngẫu nhiên 1–90, máy tự khoanh.', 'Một hàng ngang đủ 5 số là KINH, nhận cả hũ (nhiều người thì chia đều).', 'Vé có chữ 🔥 đang chờ 1 số.']),
  cangua: () => ul(['Cặp đôi hoặc 1–6 để xuất chuồng, và được tung thêm.', 'Đi theo tổng 2 xúc xắc, từng ô một; không nhảy qua quân khác.', 'Đến đúng ô có quân đối phương thì đá về chuồng.', 'Trong chuồng lên từng bậc: ô 1→2 cần tổng 2, 2→3 cần tổng 3…; cặp đôi được nâng 1 bậc.', 'Đưa 4 quân vào ô 6-5-4-3 là về đích.', 'Sau 10 giây máy tự tung xúc xắc.']),
  xidach: () => ul(['Bóc bài theo thứ tự ghi trên ghế 1, 2, 3…, nhà cái 🎩 bóc cuối.', 'Con cần từ 16 điểm, cái từ 15 điểm mới được dằn. Tối đa 5 lá.', 'Xì bàng (AA) > Xì dách (A + 10/J/Q/K) > Ngũ linh (5 lá ≤21) > điểm thường. Trên 21 là quắc.', 'Mỗi lượt 30 giây, hết giờ máy bóc hộ cho đủ tuổi rồi dằn.']),
  baucua: () => ul(['Chọn mức chip rồi chạm vào linh vật để đặt. ↶ rút lại lượt vừa đặt, x2 nhân đôi cả bàn của bạn.', 'Chủ phòng bấm LẮC NGAY, rồi kéo lồng kính lên để nặn hoặc bấm MỞ BÁT. Để yên thì tự mở sau vài giây.', 'Mỗi xúc xắc trúng cửa của bạn trả 1 lần tiền cược, kèm hoàn cược.', 'Ô viền vàng là ô đông người đặt nhất. Lịch sử chỉ để xem cho vui.']),
  mau: cfg => ul(['Đánh lá cùng màu, cùng số hoặc lá đổi màu.', cfg.anyColor ? 'Hạ cùng lúc các lá cùng số (khác màu cũng được).' : 'Hạ cùng lúc các lá giống hệt nhau (cùng số, cùng màu).', 'Hạ nhiều lá chức năng thì cộng dồn: hai lá +2 = rút 4.', 'Còn 2 lá phải bấm HÔ UNO. Bị bắt lỗi thì rút 2 lá.', '+4 chỉ đánh khi không còn lá cùng màu.', 'Mỗi lượt 30 giây, hết giờ tự rút và qua lượt.']),
  oanquan: () => ul(['Chọn một ô bên mình rồi chọn hướng rải.', 'Rải hết mà ô kế còn quân thì bốc rải tiếp (gặp ô quan thì dừng).', 'Ô kế trống, ô sau đó có quân thì được ăn; ăn dây được.', 'Quan = 10 điểm. Hết cả 2 quan thì thu quân, ai nhiều điểm hơn thắng.']),
};
