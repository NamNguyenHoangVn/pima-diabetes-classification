# Pima Indians Diabetes

Ứng dụng Next.js xuất ra trang tĩnh và được FastAPI phục vụ cùng hai endpoint dự đoán. Frontend gọi API bằng đường dẫn tương đối để toàn bộ ứng dụng dùng chung một origin.

## Cài đặt và chạy

Từ thư mục `pima_india`:

```bash
python3 -m pip install -r requirements.txt
cd frontend
npm install
npm run build
cd ..
uvicorn api:app --reload --host localhost --port 8000
```

Mở `http://localhost:8000`. Lệnh build tạo `frontend/out`, thư mục này được FastAPI phục vụ trực tiếp. Nếu cần huấn luyện lại mô hình, chạy `python3 main.py` trong thư mục `pima_india` trước khi khởi động API.

API có hai endpoint: `GET /eda-metrics` và `POST /predict`. Trang tài liệu OpenAPI bị tắt.
