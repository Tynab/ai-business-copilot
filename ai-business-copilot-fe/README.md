# Frontend: ai-business-copilot-fe

Giao diện Next.js 16 (App Router) + React 19 cho Orbit.

## Chạy

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Mở http://localhost:3000. Trình duyệt gọi `/api/*` trên chính Next.js; route `app/api/[...path]/route.ts` chuyển tiếp tới `BACKEND_INTERNAL_URL` (mặc định http://localhost:8000). Khi chạy bằng Docker Compose, biến này trỏ tới service `backend`.

## Lệnh

| Lệnh                                      | Việc                                               |
| ----------------------------------------- | -------------------------------------------------- |
| `npm run dev`                             | Chạy dev server                                    |
| `npm run build` / `npm start`             | Build và chạy bản production (output `standalone`) |
| `npm run lint`                            | ESLint (cấu hình của Next.js)                      |
| `npm run typecheck`                       | Kiểm tra kiểu TypeScript                           |
| `npm test` / `npm run test:coverage`      | Vitest + Testing Library                           |
| `npm run format` / `npm run format:check` | Prettier                                           |

## Cấu trúc

- `app/page.tsx`: khung ứng dụng, tải dữ liệu, tự làm mới mỗi 60 giây và khi quay lại tab.
- `components/`: từng màn hình (Tổng quan, Khách hàng, Công việc, Báo cáo, Hoạt động, Copilot) và hộp phê duyệt.
- `lib/api.ts`: client gọi API, báo lỗi kèm mã trạng thái.
- `lib/proxy.ts`: kiểm tra đường dẫn và lọc header cho proxy `/api`.
- `tests/`: test cho thư viện, component, trang chính và proxy.
