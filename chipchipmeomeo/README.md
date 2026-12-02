# chipchipmeomeo — trang xem phim hoạt hình của riêng mình

Trang web xem phim với hai bản cho mỗi tập: **bản gốc tiếng Anh kèm phụ đề tiếng Việt** và **bản lồng tiếng Việt**.
Viết bằng HTML/CSS/JS thuần, không cần build, không cần cài gói npm.

Những gì đã có:

- **Bắt buộc đăng nhập.** Không có nút đăng ký: chỉ quản trị viên mới tạo được tài khoản.
- **Trang Quản trị** (chỉ tài khoản admin thấy):
  - danh sách **thiết bị đang đăng nhập** (trình duyệt, hệ điều hành, IP, lần hoạt động gần nhất), đăng xuất từng thiết bị lạ;
  - **lịch sử đăng nhập**: mọi lần đăng nhập, thành công hay không, kèm thời gian, IP, thành phố/quốc gia, thiết bị. Tự đánh dấu lần đăng nhập từ nơi hoặc thiết bị mới;
  - **quản lý tài khoản**: tạo tài khoản, đặt mật khẩu mới, khóa/mở khóa, đăng xuất mọi thiết bị, xóa.
- Thư viện phim là màn hình chính, có ô tìm phim (gõ không dấu cũng được) và bộ lọc theo tình trạng lồng tiếng.
- Bấm vào phim thì sang trang xem, mở đúng tập đang xem dở và tua đến đúng chỗ.
- Đổi qua lại giữa bản phụ đề Việt và bản lồng tiếng mà vẫn giữ nguyên vị trí đang xem.
- Bật/tắt phụ đề (CC), thanh tua, toàn màn hình, phím tắt khi đang ở trong khung phim (Space/K, ←/→, F, C).
- Hết tập tự sang tập sau. Tập nào chưa có lồng tiếng thì tạm phát bản gốc kèm phụ đề tiếng Việt và ghi rõ lý do.
- Kệ phim trượt ra từ bên phải, dải "Xem phim khác" và nút phim trước/phim sau.
- Tiến độ xem lưu theo tài khoản, xem dở trên laptop thì mở điện thoại xem tiếp được.
- Bong bóng bay lên mỗi khi bấm. Hiệu ứng tự tắt nếu máy bật chế độ giảm chuyển động.

> **Về mật khẩu:** Supabase lưu mật khẩu dưới dạng đã mã hóa một chiều, nên không ai đọc lại được mật khẩu, kể cả quản trị viên.
> Đây là điều tốt: lỡ dữ liệu bị lộ thì mật khẩu cũng không bị lộ. Quản trị viên luôn có thể đặt mật khẩu mới cho bất kỳ tài khoản nào.

## 1. Chạy thử trên máy

Cần cài [Node.js](https://nodejs.org) (bản 20 trở lên).

```bash
cd chipchipmeomeo
node serve.mjs
```

Mở http://localhost:5173.

- **Chưa cấu hình Supabase:** trang chạy ở chế độ thử (chỉ trên máy), vào thẳng thư viện, không có đăng nhập và trang Quản trị. Có sẵn hai phim mẫu ngắn trong `media/demo/`.
- **Đã cấu hình** (`js/config.js` và file `.env`, xem mục 3a): chạy y như trên mạng, có đăng nhập và trang Quản trị.

Nếu đưa lên mạng mà quên cấu hình Supabase, trang sẽ không mở thư viện mà chỉ hiện thông báo "Trang chưa bật đăng nhập".

> Đừng mở thẳng file `index.html` bằng cách bấm đúp. Luôn chạy qua `node serve.mjs`.

## 2. Thêm phim của bạn

Mỗi tập cần:

| File | Ví dụ | Ghi chú |
|---|---|---|
| Video bản gốc tiếng Anh | `lumi/ep01-en.mp4` | MP4 (H.264 + AAC) để trình duyệt nào cũng phát được |
| Phụ đề tiếng Việt | `lumi/ep01-vi-sub.vtt` | Định dạng WebVTT. File `.srt` đổi sang `.vtt` được bằng Subtitle Edit hoặc ffmpeg |
| Video lồng tiếng Việt | `lumi/ep01-vi.mp4` | Cùng độ dài với bản gốc để khi đổi bản không bị lệch |
| Ảnh bìa | `covers/lumi.jpg` | Ảnh dọc tỉ lệ 3:4, khoảng 600×800 |

Rồi khai báo trong `data/films.json`:

```json
{
  "id": "lumi",
  "title": "Công chúa Lumi",
  "titleEn": "Princess Lumi",
  "cover": "covers/lumi.jpg",
  "banner": "covers/lumi-wide.jpg",
  "description": "Tóm tắt ngắn về phim.",
  "episodes": [
    {
      "n": 1,
      "title": "Tên tập",
      "sub": { "video": "lumi/ep01-en.mp4", "vtt": "lumi/ep01-vi-sub.vtt" },
      "dub": { "video": "lumi/ep01-vi.mp4" }
    }
  ]
}
```

- `id` chỉ dùng chữ thường không dấu, số và dấu gạch ngang. Đổi `id` sau này sẽ làm mất tiến độ xem của phim đó.
- `banner` (ảnh ngang 16:9) không bắt buộc. Nếu bỏ trống, khung "đang xem dở" dùng ảnh bìa.
- Tập chưa có lồng tiếng thì bỏ phần `"dub"`.
- Phần `"vtt"` của bản gốc là phụ đề tiếng Việt. Muốn bản lồng tiếng cũng có phụ đề thì thêm `"vtt": "lumi/ep01-vi.vtt"` vào phần `"dub"`.

Mẹo nén video cho nhẹ mà vẫn nét (720p, khoảng 150–250 MB cho tập 22 phút):

```bash
ffmpeg -i goc.mkv -vf scale=-2:720 -c:v libx264 -preset veryfast -crf 23 -c:a aac -b:a 128k -movflags +faststart ep01-en.mp4
```

## 3. Đưa lên mạng

| Phần | Đặt ở đâu | Vì sao |
|---|---|---|
| Trang web + hàm server (thư mục `api/`) | **Vercel** | Miễn phí, tự cập nhật khi đẩy code lên GitHub, có sẵn thông tin IP và nơi truy cập |
| Tài khoản, tiến độ xem, lịch sử đăng nhập | **Supabase** | Có sẵn đăng nhập an toàn và cơ sở dữ liệu |
| Video, phụ đề, ảnh bìa | **Cloudflare R2** | Video rất nặng. R2 không tính phí băng thông tải xuống, gói miễn phí có 10 GB lưu trữ |

**Không nên để video trên Vercel.** Gói Hobby chỉ có 100 GB băng thông mỗi tháng, và Vercel Blob gói miễn phí chỉ 1 GB với 10 GB băng thông.

### 3a. Supabase

1. Tạo tài khoản tại https://supabase.com, rồi tạo một project mới.
2. Vào **SQL Editor → New query**, dán toàn bộ nội dung `supabase/schema.sql` rồi bấm **Run**.
   File này tạo bảng tiến độ xem, bảng lịch sử đăng nhập và các hàm cho trang Quản trị. Chạy lại nhiều lần cũng không sao.
3. Vào **Authentication → Sign In / Providers**, tắt **Allow new users to sign up**. Cứ để nó tắt: trang có nút "Đăng ký" riêng, tài khoản đăng ký sẽ chờ bạn duyệt (xem mục 4). Nếu bật công tắc này thì người lạ qua mặt được bước duyệt.
4. Tạo **tài khoản quản trị đầu tiên** (tài khoản của bạn): **Authentication → Users → Add user → Create new user**, nhập email và mật khẩu, tick **Auto Confirm User**.
   Các tài khoản sau này tạo ngay trong trang Quản trị.
5. Vào **Project Settings → API Keys** (hoặc nút **Connect**). Bạn cần 3 thứ:
   - **Project URL**, ví dụ `https://xxxx.supabase.co`
   - **Publishable key** (`sb_publishable_...`, hoặc `anon` key ở bản cũ): được phép để trong code trang web
   - **Secret key** (`sb_secret_...`, hoặc `service_role` ở bản cũ): **có toàn quyền, chỉ để ở server**, tuyệt đối không dán vào code, không gửi cho ai, không đưa lên GitHub
6. Điền Project URL và Publishable key vào `js/config.js`:

```js
SUPABASE_URL: 'https://xxxx.supabase.co',
SUPABASE_KEY: 'sb_publishable_xxxx',
```

7. Chạy thử trên máy: chép `.env.example` thành `.env` rồi điền:

```
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SECRET_KEY=sb_secret_xxxx
ADMIN_EMAILS=email-cua-ban@example.com
```

`ADMIN_EMAILS` là danh sách email được mở trang Quản trị, nhiều email thì cách nhau bằng dấu phẩy.
File `.env` đã nằm trong `.gitignore` nên không bị đẩy lên GitHub.

### 3b. Cloudflare R2 (video)

1. Tạo tài khoản Cloudflare, vào **R2 Object Storage → Create bucket** (ví dụ tên `chipchipmeomeo-media`).
2. Tải lên video, phụ đề, ảnh bìa, giữ cấu trúc thư mục giống đường dẫn trong `films.json`. File lớn nên tải bằng [rclone](https://rclone.org) hoặc Cyberduck.
3. Trong bucket, mục **Settings → Public access**, bật **R2.dev subdomain** (hoặc gắn tên miền riêng). Bạn sẽ có địa chỉ dạng `https://pub-xxxx.r2.dev`.
4. Mục **Settings → CORS Policy**, dán:

```json
[
  {
    "AllowedOrigins": ["https://chipchipmeomeo.vercel.app", "http://localhost:5173"],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["Content-Length", "Content-Range", "Accept-Ranges"],
    "MaxAgeSeconds": 3600
  }
]
```

   Phụ đề `.vtt` sẽ không hiện nếu thiếu bước này.
5. Sửa `js/config.js`: `MEDIA_BASE_URL: 'https://pub-xxxx.r2.dev/',`

### 3c. Vercel (trang web)

1. Đẩy thư mục `chipchipmeomeo` lên một repo GitHub (để repo ở chế độ **Private**).
2. Vào https://vercel.com → **Add New → Project** → chọn repo.
3. Đặt **Project Name** là `chipchipmeomeo` để có địa chỉ `chipchipmeomeo.vercel.app` (nếu tên đã có người dùng, Vercel sẽ thêm đuôi). **Framework Preset: Other**, để trống Build Command và Output Directory.
4. Mở **Environment Variables**, thêm 3 biến giống file `.env`: `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `ADMIN_EMAILS`. Rồi bấm **Deploy**.
   (Thêm biến sau khi đã deploy thì phải **Redeploy** để có hiệu lực.)
5. Cập nhật lại CORS ở bước 3b và **Site URL** trong Supabase (**Authentication → URL Configuration**) thành địa chỉ Vercel của bạn.

Mỗi lần thêm phim: tải video lên R2, sửa `data/films.json`, đẩy lên GitHub, Vercel tự cập nhật.

## 4. Dùng trang Quản trị

Đăng nhập bằng email có trong `ADMIN_EMAILS`, bấm **Quản trị** trên thanh đầu trang.

- **Chờ duyệt**: người lạ bấm "Đăng ký" ở màn hình đăng nhập sẽ hiện ở đầu trang Quản trị, và có số đỏ nhỏ cạnh chữ "Quản trị". Bấm **Duyệt** thì họ đăng nhập được, bấm **Từ chối** thì yêu cầu bị xóa. Tối đa 20 yêu cầu chờ cùng lúc để chống gửi bừa.
- Thấy một dòng **"Không vào được"** lạ trong lịch sử: có người thử đoán mật khẩu. Nếu xuất hiện nhiều lần, hãy đặt mật khẩu mới dài và khó đoán (dùng nút "Tạo ngẫu nhiên").
- Thấy **"Nơi/thiết bị mới"** mà không phải bạn: vào **Thiết bị đang đăng nhập** bấm "Đăng xuất thiết bị này", rồi đặt mật khẩu mới cho tài khoản đó.
- **Khóa** một tài khoản: tài khoản bị đăng xuất khỏi mọi thiết bị và không đăng nhập lại được cho tới khi mở khóa.
- **Đặt mật khẩu mới** cho người khác: họ bị đăng xuất khỏi mọi thiết bị luôn.

Một thiết bị bị đăng xuất từ xa sẽ mất quyền chậm nhất sau khoảng 1 giờ (thời hạn của mã đăng nhập). Thường thì mất ngay khi trang tải lại.

## 5. Lưu ý bảo mật

- Gói Vercel Hobby (miễn phí) dành cho mục đích cá nhân, phi thương mại.
- **Secret key chỉ nằm trong biến môi trường của Vercel và file `.env` trên máy bạn.** Nếu lỡ để lộ, vào Supabase → API Keys tạo khóa mới và xóa khóa cũ.
- **Video trên R2 công khai chưa có khóa riêng.** Đăng nhập chặn người lạ vào trang, nhưng ai có đúng đường link video vẫn mở được video đó. Muốn chặn hẳn thì bước sau sẽ làm bucket riêng tư và link video có hạn dùng.
- Chỉ đưa lên những phim bạn có quyền sử dụng.

## Cấu trúc thư mục

```
index.html            khung trang
css/style.css         giao diện
js/config.js          cấu hình công khai (Supabase URL + publishable key, nơi đặt video)
js/app.js             thư viện, trang xem, kệ phim, trình phát, đăng nhập
js/admin.js           trang Quản trị
js/store.js           đăng nhập, tiến độ xem, gọi hàm server
js/bubbles.js         hiệu ứng bong bóng
js/util.js            hàm phụ
api/admin.js          hàm server: quản lý tài khoản, thiết bị, lịch sử (chỉ admin)
api/register.js       hàm server: nhận yêu cầu đăng ký (tạo tài khoản ở trạng thái chờ duyệt)
api/log.js            hàm server: ghi lại mỗi lần đăng nhập kèm IP, nơi, thiết bị
api/_lib.js           phần dùng chung của hàm server
data/films.json       danh sách phim
supabase/schema.sql   bảng và quyền truy cập trong Supabase
serve.mjs             server chạy thử trên máy (chạy được cả thư mục api/)
.env.example          mẫu biến môi trường cho server
media/                video và ảnh mẫu
```
