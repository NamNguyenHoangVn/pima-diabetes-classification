# Phân loại nguy cơ tiểu đường — Pima Indians

Ứng dụng demo học máy dự đoán nhãn nhị phân `Outcome` từ bộ dữ liệu Pima Indians Diabetes. Backend FastAPI phục vụ cả giao diện Next.js đã export tĩnh và API trên cùng một địa chỉ; có thể tạo link chia sẻ tạm thời bằng Cloudflare Tunnel.

## Công nghệ

- **Scikit-learn**: tiền xử lý, KNN, cross-validation và đánh giá.
- **FastAPI**: API dự đoán và phục vụ giao diện tĩnh.
- **Joblib**: lưu/tải mô hình đã huấn luyện.
- **Next.js App Router** và **Tailwind CSS**: giao diện web.
- **Recharts**: biểu đồ phân tích dữ liệu và đánh giá mô hình.
- **Cloudflare Tunnel**: tạo URL công khai tạm thời qua `trycloudflare.com`.

## Kiến trúc và ML pipeline

Trình duyệt tải frontend tĩnh từ FastAPI. Giao diện gọi `GET /eda-metrics` để lấy số liệu và biểu đồ, và `POST /predict` để nhận dự đoán. Hai endpoint và frontend dùng chung origin; tài liệu API bị tắt.

Quy trình huấn luyện trong `main.py`:

1. Đọc CSV không có header, gán tên cột và khảo sát phân phối `Outcome` cùng các số 0 bất hợp lý.
2. Chia train/test theo tỷ lệ 80/20, dùng `stratify=y`.
3. Trong pipeline, chuyển số 0 ở `Glucose`, `BloodPressure`, `SkinThickness`, `Insulin`, `BMI` thành `NaN`, rồi điền median.
4. Chuẩn hóa dữ liệu bằng `StandardScaler`.
5. Huấn luyện `KNeighborsClassifier`.
6. Dùng `GridSearchCV` với Stratified 5-fold để chọn `n_neighbors` trong `[3, 5, 7, 11]`, tối ưu ROC-AUC.
7. Lưu mô hình tốt nhất vào `knn_pima_model.pkl`.

## Cấu trúc dự án

```text
pima_india/
├── api.py                       # FastAPI, API và static frontend
├── main.py                      # Huấn luyện, đánh giá và lưu mô hình
├── ml_utils.py                  # Pipeline và xử lý số 0
├── knn_pima_model.pkl           # Mô hình Joblib
├── pima-indians-diabetes.csv    # Dữ liệu đầu vào
├── requirements.txt             # Thư viện Python
├── start_public.sh              # Khởi chạy ứng dụng và Cloudflare Tunnel
└── frontend/
    ├── src/app/                 # Next.js App Router
    ├── package.json
    └── out/                     # Sinh ra bởi npm run build
```

## Cài đặt và chạy trên máy

Cần có Python 3, Node.js và npm. Từ thư mục `pima_india`:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python main.py
cd frontend
npm install
npm run build
cd ..
python -m uvicorn api:app --host localhost --port 8000
```

Mở **http://localhost:8000**. Lệnh build tạo `frontend/out`, thư mục này được FastAPI phục vụ trực tiếp. Nếu mô hình đã tồn tại và không cần huấn luyện lại, có thể bỏ qua `python main.py`.

## Chia sẻ qua Internet

Cài Cloudflare Tunnel một lần:

```bash
brew install cloudflared
```

Trong thư mục `pima_india`, chạy:

```bash
./start_public.sh
```

Script in URL `https://...trycloudflare.com` sau khi tunnel sẵn sàng. Giữ Terminal mở trong lúc chia sẻ; nhấn `Ctrl+C`, đóng Terminal hoặc tắt máy sẽ dừng server và làm link ngừng hoạt động. URL TryCloudflare là tạm thời và thay đổi sau mỗi lần chạy.

## Chuyển dự án sang máy khác

Cài Python/Node.js/npm và các dependency từ `requirements.txt` cùng `frontend/package.json`, sau đó build frontend để tạo `frontend/out` trước khi chạy API. Nên chạy lại `python main.py` trên máy đích để tạo mô hình tương thích với phiên bản Scikit-learn đang cài. Để chia sẻ công khai, máy đích cần cài `cloudflared` và có kết nối Internet.

> **Lưu ý:** Đây là dự án học tập/demo trên bộ dữ liệu Pima Indians; kết quả không thay thế chẩn đoán hoặc tư vấn y khoa.
