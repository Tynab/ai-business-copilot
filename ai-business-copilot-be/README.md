# Backend: ai-business-copilot-be

API FastAPI cho CRM, quản lý công việc, dashboard và AI Copilot (LangChain + OpenAI).

## Chạy

```bash
python3.13 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt   # hoặc requirements.txt nếu chỉ cần chạy
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

- Swagger UI: http://localhost:8000/docs (đăng nhập qua `POST /api/auth/login`, phiên nằm trong cookie `HttpOnly`).
- Kiểm tra sống: `GET /api/health`.
- Chưa có `OPENAI_API_KEY` thì Copilot vẫn chạy ở chế độ demo cục bộ.
- Ở dev, nếu không đặt `JWT_SECRET`, mỗi lần khởi động dùng một khoá ngẫu nhiên nên phiên cũ hết hiệu lực khi restart.

## Cấu trúc

| File | Vai trò |
| --- | --- |
| `app/main.py` | Định nghĩa API, phân quyền theo vai trò |
| `app/config.py` | Đọc và kiểm tra biến môi trường |
| `app/auth.py` | Cookie phiên JWT, băm mật khẩu, khoá tạm đăng nhập |
| `app/database.py` | Kết nối SQLite hoặc PostgreSQL, transaction |
| `app/store.py` | Schema, dữ liệu mẫu, đọc ghi dữ liệu và audit log |
| `app/metrics.py` | Số liệu dashboard và báo cáo |
| `app/copilot.py` | Copilot: công cụ đọc dữ liệu, biểu đồ, đề xuất cần phê duyệt |

## PostgreSQL

Backend dùng PostgreSQL khi có đủ năm biến:

```env
DB_HOST=localhost
DB_PORT=5432
DB_USER=orbit_user
DB_PASS=your_password
DATABASE=orbit
```

Database cần tồn tại trước. Khi khởi động, backend tạo bảng còn thiếu và dữ liệu mẫu (nếu `SEED_DEMO_DATA=true` và database trống). Để trống cả năm biến thì dùng SQLite ở `DATABASE_PATH`; khai báo thiếu biến nào thì backend dừng và báo tên biến đó.

## Kiểm thử

```bash
ruff check . && ruff format --check .
pytest --cov                      # SQLite tạm cho mỗi test
DB_HOST=127.0.0.1 DB_PORT=5432 DB_USER=orbit DB_PASS=orbit DATABASE=orbit pytest   # PostgreSQL
```

Chạy trên PostgreSQL sẽ xoá và tạo lại các bảng của database được chỉ định, nên chỉ dùng một database riêng cho test.
