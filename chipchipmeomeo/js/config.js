// Cấu hình của trang. Đây là file duy nhất bạn cần sửa khi đưa lên mạng.
export const CONFIG = {
  // Để trống hai dòng Supabase (mặc định): trang dành cho một người, vào thẳng không cần đăng nhập,
  // tiến độ xem lưu trong trình duyệt. Chỉ điền khi muốn có tài khoản và đồng bộ tiến độ giữa nhiều máy.
  SUPABASE_URL: 'https://uxkxxujscmhgnyfkmutj.supabase.co',        // ví dụ: 'https://abcdxyz.supabase.co'
  SUPABASE_KEY: 'sb_publishable_nFvOxN8U4iLV4-Nmpq4rYQ_bbBUEztA',        // khóa publishable (sb_publishable_...) hoặc anon key. KHÔNG dùng service_role.

  // Nơi đặt video, phụ đề và ảnh bìa. Đường dẫn trong data/films.json được nối vào sau địa chỉ này.
  // Chạy thử trên máy: 'media/'. Khi dùng Cloudflare R2: 'https://pub-xxxxxxxx.r2.dev/'
  MEDIA_BASE_URL: 'media/',

  // Danh sách phim
  FILMS_URL: 'data/films.json',
};
