# AI Business Copilot (Orbit)

[![CI](https://github.com/Tynab/ai-business-copilot/actions/workflows/ci.yml/badge.svg)](https://github.com/Tynab/ai-business-copilot/actions/workflows/ci.yml)

Orbit là bảng điều hành doanh nghiệp nhỏ: quản lý khách hàng, công việc theo Kanban, báo cáo vận hành và một **AI Copilot** biết đọc dữ liệu thật của hệ thống. Copilot chỉ *đề xuất* hành động ghi dữ liệu; người có quyền phải duyệt thì hệ thống mới tạo công việc.

| Thư mục | Nội dung |
| --- | --- |
| [`ai-business-copilot-be`](ai-business-copilot-be) | API FastAPI, SQLite hoặc PostgreSQL, LangChain + OpenAI |
| [`ai-business-copilot-fe`](ai-business-copilot-fe) | Giao diện Next.js 16 / React 19, proxy `/api` tới backend |

## Tính năng

- **Tổng quan:** doanh thu đang quản lý, pipeline, khách cần chú ý, việc quá hạn.
- **Khách hàng:** tìm theo tên, công ty, email, người phụ trách; thêm khách hàng mới.
- **Công việc:** bảng Kanban, chuyển trạng thái, tự hoàn tác và báo lỗi khi lưu thất bại.
- **Báo cáo:** phân bổ khách hàng, tiến độ công việc, danh mục theo nhân viên.
- **Hoạt động:** thông báo và audit log (chỉ admin, manager xem được audit log).
- **AI Copilot:** hỏi đáp trên dữ liệu (tool calling), vẽ biểu đồ trong khung chat, tìm web, đề xuất việc follow-up cần phê duyệt. Không có `OPENAI_API_KEY` thì Copilot chạy chế độ demo cục bộ.
- **Bảo mật:** cookie phiên `HttpOnly` ký JWT, mật khẩu băm Argon2 (mỗi tài khoản một mật khẩu, đổi được trong app), phân quyền theo vai trò, khoá tạm đăng nhập sau nhiều lần sai (trình duyệt đã từng đăng nhập không bị người khác khoá lây), giới hạn số lần hỏi Copilot, header bảo mật ở frontend.

## Kiến trúc

```
Trình duyệt ──► Next.js (cổng 3000) ──/api/*──► FastAPI (cổng 8000) ──► PostgreSQL / SQLite
                                                     └──► OpenAI (tuỳ chọn)
```

Trình duyệt chỉ nói chuyện với Next.js. Route `/api/[...path]` chuyển tiếp yêu cầu tới backend, nên cookie phiên luôn cùng origin và không cần mở CORS ra ngoài.

## Chạy nhanh bằng Docker Compose

```bash
cp .env.example .env
# Điền POSTGRES_PASSWORD, JWT_SECRET (>= 32 ký tự) và SEED_USER_PASSWORD
docker compose up --build
```

Mở http://localhost:3000 và đăng nhập `admin@orbit.local` với mật khẩu là `SEED_USER_PASSWORD` bạn vừa đặt. Ba tài khoản mẫu còn lại dùng `SEED_PASSWORD_MANAGER`, `SEED_PASSWORD_SALES`, `SEED_PASSWORD_VIEWER`; để trống thì backend tự tạo và in ra log một lần (`docker compose logs backend`). Swagger của backend ở http://localhost:8000/docs (chỉ mở trên máy local). PostgreSQL không mở cổng ra ngoài.

## Chạy khi phát triển

Cần Python 3.13 và Node.js 22.

```bash
# Backend
cd ai-business-copilot-be
python3.13 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000

# Frontend (terminal khác)
cd ai-business-copilot-fe
npm ci
cp .env.example .env.local
npm run dev
```

Mỗi tài khoản mẫu có mật khẩu riêng. Mật khẩu nào không được đặt (ở dev, kể cả `SEED_USER_PASSWORD`) thì backend tạo ngẫu nhiên và in ra log một lần, lúc tạo tài khoản. Trong repo không có mật khẩu nào được viết sẵn. Backend tự tạo SQLite ở `./data/orbit.db` nếu không khai báo PostgreSQL.

## Tài khoản mẫu và quyền

| Email | Vai trò | Được làm |
| --- | --- | --- |
| `admin@orbit.local` | admin | Mọi việc, xem audit log, duyệt đề xuất của Copilot |
| `manager@orbit.local` | manager | Như admin |
| `sales@orbit.local` | sales | Thêm khách hàng, tạo và chuyển công việc, hỏi Copilot |
| `viewer@orbit.local` | viewer | Chỉ xem và hỏi Copilot |

Tài khoản mẫu chỉ được tạo khi database chưa có người dùng; manager, sales và viewer chỉ được tạo khi `SEED_DEMO_DATA=true`. Người dùng đổi mật khẩu của mình bằng nút khoá ở thanh bên. Hãy đổi mật khẩu hoặc tắt `SEED_DEMO_DATA` trước khi dùng thật.

Đề xuất của Copilot được lưu ở server với trạng thái chờ duyệt và chỉ được duyệt hoặc từ chối một lần. Người duyệt sửa được nội dung công việc nhưng không đổi được khách hàng của đề xuất. Viewer hỏi Copilot được nhưng không dùng tìm kiếm web. Copilot không thấy email và số điện thoại của khách, và câu tìm kiếm web có thông tin liên hệ của khách sẽ bị chặn.

## Kiểm thử và chất lượng mã

```bash
# Backend: lint, format, test (SQLite); thêm biến DB_* để chạy trên PostgreSQL
cd ai-business-copilot-be
ruff check . && ruff format --check . && pytest --cov

# Frontend
cd ai-business-copilot-fe
npm run lint && npm run typecheck && npm run format:check && npm test && npm run build
```

GitHub Actions ([`ci.yml`](.github/workflows/ci.yml)) chạy các bước trên cho mỗi pull request, chạy test backend trên cả SQLite và PostgreSQL, kiểm tra lỗ hổng thư viện (`pip-audit`, `npm audit`), build hai Docker image và quét bí mật bị lộ bằng Gitleaks. Dependabot cập nhật thư viện hằng tuần.

## Biến môi trường chính

| Biến | Nơi dùng | Ý nghĩa |
| --- | --- | --- |
| `APP_ENV` | backend | `development` hoặc `production`. Production bắt buộc `JWT_SECRET` mạnh và `SEED_USER_PASSWORD` |
| `JWT_SECRET` | backend | Khoá ký cookie phiên, ít nhất 32 ký tự |
| `SEED_USER_PASSWORD` | backend | Mật khẩu của `admin@orbit.local` khi database trống |
| `SEED_PASSWORD_MANAGER`, `SEED_PASSWORD_SALES`, `SEED_PASSWORD_VIEWER` | backend | Mật khẩu riêng của từng tài khoản mẫu; để trống thì tự tạo và in ra log |
| `BUSINESS_TIMEZONE` | backend | Múi giờ tính "hôm nay", hạn và quá hạn (mặc định `Asia/Ho_Chi_Minh`). Thời điểm được lưu theo UTC |
| `COPILOT_MAX_REQUESTS`, `COPILOT_WINDOW_SECONDS` | backend | Số câu hỏi Copilot mỗi người trong một khoảng thời gian (mặc định 20 câu / 10 phút) |
| `COPILOT_MAX_CONCURRENCY`, `COPILOT_DEADLINE_SECONDS` | backend | Số yêu cầu Copilot chạy cùng lúc (4) và thời gian tối đa cho một câu hỏi (90 giây) |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | backend | Bật Copilot dùng OpenAI. Để trống thì chạy chế độ demo |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS`, `DATABASE` | backend | PostgreSQL. Để trống cả năm biến thì dùng SQLite |
| `SESSION_COOKIE_SECURE` | backend | `true` khi chạy sau HTTPS |
| `BACKEND_INTERNAL_URL` | frontend | Địa chỉ backend cho proxy `/api` |
| `NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS` | frontend | `false` để ẩn hộp tài khoản demo trên trang đăng nhập |

Danh sách đầy đủ có trong [`ai-business-copilot-be/.env.example`](ai-business-copilot-be/.env.example) và [`ai-business-copilot-fe/.env.example`](ai-business-copilot-fe/.env.example).

## Giới hạn đã biết

- Bộ đếm khoá đăng nhập và giới hạn Copilot nằm trong bộ nhớ của từng tiến trình. Khi chạy nhiều bản backend, cần chuyển sang kho dùng chung như Redis.
- Người chưa từng đăng nhập trên trình duyệt đó vẫn có thể bị khoá tạm khi ai đó cố đoán mật khẩu email của họ. Muốn tách theo địa chỉ IP thì cần một reverse proxy tin cậy đặt trước frontend.
- Thông báo dùng chung cho cả hệ thống, chưa có trạng thái đã đọc riêng cho từng người.
