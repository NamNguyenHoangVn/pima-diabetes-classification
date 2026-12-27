"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  Activity,
  Check,
  ChevronDown,
  HeartPulse,
  LoaderCircle,
  ShieldAlert,
  Stethoscope,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const BASIC_FIELDS = [
  {
    key: "Glucose",
    label: "Đường huyết",
    unit: "mg/dL",
    min: 40,
    max: 250,
    step: 1,
    initial: "120",
    range: "Khoảng tham khảo: 40–250 mg/dL",
  },
  {
    key: "BMI",
    label: "Chỉ số khối cơ thể",
    unit: "kg/m²",
    min: 15,
    max: 60,
    step: 0.1,
    initial: "28.5",
    range: "Khoảng tham khảo: 15–60 kg/m²",
  },
  {
    key: "Age",
    label: "Tuổi",
    unit: "năm",
    min: 21,
    max: 90,
    step: 1,
    initial: "31",
    range: "Khoảng tham khảo: 21–90 tuổi",
  },
  {
    key: "Pregnancies",
    label: "Số lần mang thai",
    unit: "lần",
    min: 0,
    max: 17,
    step: 1,
    initial: "2",
    range: "Khoảng tham khảo: 0–17 lần",
  },
] as const;

const SUPPLEMENTARY_FIELDS = [
  {
    key: "BloodPressure",
    label: "Huyết áp tâm trương",
    unit: "mmHg",
    step: 1,
    initial: "72",
    median: 72,
    range: "Tham khảo bộ dữ liệu: 24–122 mmHg",
  },
  {
    key: "Insulin",
    label: "Insulin huyết thanh",
    unit: "μU/mL",
    step: 1,
    initial: "125",
    median: 125,
    range: "Tham khảo bộ dữ liệu: 14–846 μU/mL",
  },
  {
    key: "SkinThickness",
    label: "Độ dày nếp gấp da",
    unit: "mm",
    step: 1,
    initial: "29",
    median: 29,
    range: "Tham khảo bộ dữ liệu: 7–99 mm",
  },
  {
    key: "DiabetesPedigreeFunction",
    label: "Chỉ số di truyền",
    unit: "điểm",
    step: 0.0001,
    initial: "0.3725",
    median: 0.3725,
    range: "Tham khảo bộ dữ liệu: 0.078–2.42",
  },
] as const;

const ALL_FIELDS = [...BASIC_FIELDS, ...SUPPLEMENTARY_FIELDS] as const;
type FeatureKey = (typeof ALL_FIELDS)[number]["key"];
type Tab = "predict" | "analysis" | "model";
type EdaMetrics = {
  outcome_distribution: { outcome: number; count: number; percentage: number }[];
  zero_counts: { feature: string; count: number }[];
  correlation_matrix: Record<string, Record<string, number | null>>;
  evaluation: {
    confusion_matrix: number[][];
    recall: number;
    f1_score: number;
    roc_auc: number;
  };
  roc_curve: { fpr: number; tpr: number }[];
};
type Prediction = { prediction: number; probability: number };

const DEFAULT_VALUES = Object.fromEntries(
  ALL_FIELDS.map(({ key, initial }) => [key, initial]),
) as Record<FeatureKey, string>;

const SHORT_LABELS: Record<string, string> = {
  Pregnancies: "Thai kỳ",
  Glucose: "Glucose",
  BloodPressure: "Huyết áp",
  SkinThickness: "Nếp da",
  Insulin: "Insulin",
  BMI: "BMI",
  DiabetesPedigreeFunction: "Di truyền",
  Age: "Tuổi",
  Outcome: "Outcome",
};

async function fetchMetrics(signal?: AbortSignal): Promise<EdaMetrics> {
  const response = await fetch("/eda-metrics", { signal });
  if (!response.ok) throw new Error(`Không tải được dữ liệu (${response.status})`);
  return (await response.json()) as EdaMetrics;
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

function correlationColor(value: number | null) {
  if (value === null) return "#f1f5f9";
  const alpha = Math.min(Math.abs(value) * 0.58 + 0.08, 0.66);
  return value >= 0
    ? `rgba(14, 116, 110, ${alpha})`
    : `rgba(225, 89, 70, ${alpha})`;
}

function Panel({
  title,
  description,
  children,
  className = "",
}: {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`surface-panel ${className}`}>
      <div className="mb-5">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {description && (
          <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
        )}
      </div>
      {children}
    </section>
  );
}

export default function Home() {
  const [activeTab, setActiveTab] = useState<Tab>("predict");
  const [metrics, setMetrics] = useState<EdaMetrics | null>(null);
  const [metricsError, setMetricsError] = useState("");
  const [values, setValues] = useState(DEFAULT_VALUES);
  const [prediction, setPrediction] = useState<Prediction | null>(null);
  const [predictionError, setPredictionError] = useState("");
  const [isPredicting, setIsPredicting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void fetchMetrics(controller.signal)
      .then(setMetrics)
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        setMetricsError(
          error instanceof Error ? error.message : "Không thể tải dữ liệu phân tích.",
        );
      });
    return () => controller.abort();
  }, []);

  function updateValue(key: FeatureKey, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
    setPrediction(null);
    setPredictionError("");
  }

  async function handlePredict(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsPredicting(true);
    setPrediction(null);
    setPredictionError("");
    try {
      const patient = Object.fromEntries(
        ALL_FIELDS.map((field) => {
          const value = values[field.key].trim();
          return [
            field.key,
            value === "" && "median" in field ? field.median : Number(value),
          ];
        }),
      );
      const response = await fetch("/predict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patient),
      });
      if (!response.ok) {
        const body = (await response.json()) as { detail?: string };
        throw new Error(body.detail ?? `Không thể dự đoán (${response.status})`);
      }
      setPrediction((await response.json()) as Prediction);
    } catch (error) {
      setPredictionError(
        error instanceof Error ? error.message : "Không thể kết nối tới dịch vụ dự đoán.",
      );
    } finally {
      setIsPredicting(false);
    }
  }

  return (
    <main className="min-h-screen">
      <header className="top-navbar">
        <div className="navbar-inner">
          <div className="flex items-center gap-3">
            <div className="navbar-mark" aria-hidden="true">
              <HeartPulse size={19} />
            </div>
            <h1 className="text-sm font-semibold tracking-tight text-slate-900 sm:text-base">
              Đánh giá nguy cơ tiểu đường
            </h1>
          </div>
          <nav className="top-tabs" aria-label="Điều hướng chính" role="tablist">
            <NavTab
              active={activeTab === "predict"}
              onClick={() => setActiveTab("predict")}
            >
              Dự đoán
            </NavTab>
            <NavTab
              active={activeTab === "analysis"}
              onClick={() => setActiveTab("analysis")}
            >
              Phân tích
            </NavTab>
            <NavTab
              active={activeTab === "model"}
              onClick={() => setActiveTab("model")}
            >
              Mô hình
            </NavTab>
          </nav>
        </div>
      </header>

      <div className="page-content">
        {activeTab === "predict" ? (
          <section className="prediction-grid">
            <div className="mb-7 max-w-3xl">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-teal-700">
                <Activity size={15} />
                Pima Indians · mô hình KNN
              </div>
              <h2 className="max-w-2xl text-3xl font-semibold leading-tight tracking-tight text-slate-950 sm:text-[38px]">
                Bệnh nhân này có nguy cơ mắc tiểu đường không?
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
                Nhập các chỉ số cơ bản để nhận kết quả dự đoán tham khảo. Các chỉ số
                bổ sung có thể giữ giá trị trung vị gợi ý.
              </p>
            </div>

            <div className="grid items-start gap-5 xl:grid-cols-[1.05fr_0.95fr]">
              <form className="form-card" onSubmit={handlePredict}>
                <div className="mb-5">
                  <p className="section-eyebrow">01 · Chỉ số cơ bản · bắt buộc</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Điền đủ bốn thông tin để tiếp tục đánh giá.
                  </p>
                </div>
                <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
                  {BASIC_FIELDS.map((field) => (
                    <FieldInput
                      key={field.key}
                      field={field}
                      value={values[field.key]}
                      onChange={(value) => updateValue(field.key, value)}
                      required
                    />
                  ))}
                </div>

                <details className="supplementary-group">
                  <summary>
                    <span>
                      <span className="block text-sm font-semibold text-slate-800">
                        Chỉ số xét nghiệm bổ sung
                      </span>
                      <span className="mt-1 block text-xs font-normal text-slate-500">
                        Có thể chỉnh sửa hoặc để giá trị trung vị gợi ý.
                      </span>
                    </span>
                    <ChevronDown size={17} className="details-chevron" />
                  </summary>
                  <div className="grid gap-x-4 gap-y-4 border-t border-slate-100 px-4 pb-4 pt-4 sm:grid-cols-2">
                    {SUPPLEMENTARY_FIELDS.map((field) => (
                      <FieldInput
                        key={field.key}
                        field={field}
                        value={values[field.key]}
                        onChange={(value) => updateValue(field.key, value)}
                        required={false}
                      />
                    ))}
                  </div>
                </details>

                <button
                  className="submit-button mt-5 w-full"
                  type="submit"
                  disabled={isPredicting}
                >
                  {isPredicting ? (
                    <LoaderCircle size={18} className="animate-spin" />
                  ) : (
                    <Stethoscope size={18} />
                  )}
                  {isPredicting ? "Đang đánh giá..." : "Đánh giá nguy cơ"}
                </button>
                <p className="mt-3 text-center text-[11px] leading-5 text-slate-400">
                  Công cụ học tập, không thay thế chẩn đoán hoặc tư vấn y khoa.
                </p>
              </form>

              <div className="space-y-5">
                <section className="surface-panel">
                  <div className="mb-4 flex items-start justify-between gap-4">
                    <div>
                      <p className="section-eyebrow">Theo dõi chỉ số</p>
                      <h3 className="mt-1 text-base font-semibold text-slate-900">
                        Tóm tắt đầu vào
                      </h3>
                    </div>
                    <span className="rounded-full border border-slate-200 px-2.5 py-1 text-[10px] font-medium text-slate-500">
                      Cập nhật trực tiếp
                    </span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-1 2xl:grid-cols-3">
                    <IndicatorCard
                      label="Đường huyết"
                      value={values.Glucose}
                      unit="mg/dL"
                      maximum={250}
                      threshold={126}
                    />
                    <IndicatorCard
                      label="BMI"
                      value={values.BMI}
                      unit="kg/m²"
                      maximum={60}
                      threshold={30}
                    />
                    <IndicatorCard
                      label="Tuổi"
                      value={values.Age}
                      unit="năm"
                      maximum={90}
                      threshold={45}
                    />
                  </div>
                  <p className="mt-4 border-t border-slate-100 pt-3 text-[11px] leading-5 text-slate-400">
                    Mức “Bình thường / Cao” chỉ là ngưỡng minh họa cho giao diện, không
                    phải tiêu chuẩn chẩn đoán.
                  </p>
                </section>

                <section className="surface-panel result-card" aria-live="polite">
                  <div className="mb-4 flex items-center gap-2">
                    <div className="result-icon">
                      {prediction ? <Check size={17} /> : <Activity size={17} />}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">
                      Kết quả đánh giá
                    </h3>
                  </div>
                  {prediction ? (
                    <PredictionResult prediction={prediction} />
                  ) : predictionError ? (
                    <div className="result-empty result-error">
                      <ShieldAlert size={19} />
                      <p>{predictionError}</p>
                    </div>
                  ) : (
                    <div className="result-empty">
                      <p>
                        Chỉ số minh họa thay đổi theo thông tin bạn nhập. Kết quả dự
                        đoán sẽ hiện ở đây.
                      </p>
                    </div>
                  )}
                </section>
              </div>
            </div>
          </section>
        ) : activeTab === "analysis" ? (
          <AnalysisTab metrics={metrics} error={metricsError} />
        ) : (
          <ModelTab metrics={metrics} error={metricsError} />
        )}

        <footer className="page-footer">
          Pima Indians Diabetes · Mô hình phục vụ mục đích học tập, không dùng thay thế
          đánh giá y tế.
        </footer>
      </div>
    </main>
  );
}

function NavTab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      className={`nav-tab ${active ? "nav-tab-active" : ""}`}
      role="tab"
      aria-selected={active}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function FieldInput({
  field,
  value,
  onChange,
  required,
}: {
  field: {
    key: FeatureKey;
    label: string;
    unit: string;
    step: number;
    initial: string;
    range: string;
    min?: number;
    max?: number;
  };
  value: string;
  onChange: (value: string) => void;
  required: boolean;
}) {
  return (
    <label className="input-field">
      <span className="flex items-center justify-between gap-2">
        <span>{field.label}</span>
        <span className="text-[10px] font-normal text-slate-400">{field.unit}</span>
      </span>
      <input
        type="number"
        name={field.key}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        min={field.min ?? 0}
        max={field.max}
        step={field.step}
        required={required}
        className="text-input"
      />
      <span className="field-hint">{field.range}</span>
    </label>
  );
}

function IndicatorCard({
  label,
  value,
  unit,
  maximum,
  threshold,
}: {
  label: string;
  value: string;
  unit: string;
  maximum: number;
  threshold: number;
}) {
  const numericValue = Number(value);
  const hasValue = value.trim() !== "" && Number.isFinite(numericValue);
  const high = hasValue && numericValue >= threshold;
  const progress = hasValue
    ? Math.max(0, Math.min(numericValue / maximum, 1))
    : 0;
  const circumference = 2 * Math.PI * 25;

  return (
    <div className={`indicator-card ${high ? "indicator-high" : ""}`}>
      <div className="indicator-ring">
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <circle className="ring-track" cx="32" cy="32" r="25" />
          <circle
            className={`ring-value ${high ? "ring-value-high" : ""}`}
            cx="32"
            cy="32"
            r="25"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - progress)}
          />
        </svg>
        <span className="ring-number">
          {hasValue ? numericValue.toLocaleString("vi-VN") : "—"}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold text-slate-800">{label}</p>
        <p className="mt-0.5 text-[10px] text-slate-400">{unit}</p>
        <span className={`indicator-status ${high ? "status-high" : "status-normal"}`}>
          {hasValue ? (high ? "Cao" : "Bình thường") : "Chưa nhập"}
        </span>
      </div>
    </div>
  );
}

function PredictionResult({ prediction }: { prediction: Prediction }) {
  const positive = prediction.prediction === 1;
  const percentage = Math.max(0, Math.min(prediction.probability * 100, 100));
  return (
    <div className={`prediction-result ${positive ? "prediction-positive" : "prediction-negative"}`}>
      <div className="flex items-start gap-3">
        <div className="prediction-symbol">
          {positive ? <ShieldAlert size={20} /> : <Check size={20} />}
        </div>
        <div>
          <p className="text-base font-semibold">
            {positive ? "Nguy cơ cao / Dương tính" : "Nguy cơ thấp / Âm tính"}
          </p>
          <p className="mt-1 text-xs opacity-75">
            Kết quả phân loại của mô hình trên dữ liệu đã nhập.
          </p>
        </div>
      </div>
      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-medium opacity-80">Xác suất lớp dương tính</span>
          <strong className="text-sm">{formatPercent(prediction.probability)}</strong>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-label="Xác suất lớp dương tính"
          aria-valuenow={Math.round(percentage)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="progress-fill" style={{ width: `${percentage}%` }} />
        </div>
      </div>
    </div>
  );
}

function AnalysisTab({
  metrics,
  error,
}: {
  metrics: EdaMetrics | null;
  error: string;
}) {
  const features = metrics ? Object.keys(metrics.correlation_matrix) : [];
  return (
    <section className="data-grid">
      <div className="mb-2">
        <p className="section-eyebrow">Khám phá dữ liệu</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">
          Phân tích dữ liệu Pima
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          Phân phối nhãn, giá trị 0 bất hợp lý và tương quan giữa các biến.
        </p>
      </div>
      {error && <ErrorNotice message={error} />}
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Phân phối Outcome" description="Số lượng và tỷ lệ của mỗi nhãn.">
          {metrics ? (
            <>
              <div className="chart-area h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.outcome_distribution} margin={{ top: 12, right: 12, left: -15, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#edf1f5" />
                    <XAxis dataKey="outcome" tickFormatter={(value) => `Outcome ${value}`} />
                    <YAxis />
                    <Tooltip formatter={(value) => [`${value} bệnh nhân`, "Số lượng"]} />
                    <Bar dataKey="count" radius={[7, 7, 0, 0]} maxBarSize={74}>
                      {metrics.outcome_distribution.map((row) => (
                        <Cell key={row.outcome} fill={row.outcome === 1 ? "#d9534f" : "#158577"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap gap-2">
                {metrics.outcome_distribution.map((row) => (
                  <div className="data-chip" key={row.outcome}>
                    Outcome {row.outcome} <strong>{row.count}</strong> ({row.percentage}%)
                  </div>
                ))}
              </div>
            </>
          ) : (
            <ChartLoading error={error} />
          )}
        </Panel>
        <Panel title="Số giá trị 0 bất hợp lý" description="Năm chỉ số sinh học được xử lý như dữ liệu thiếu.">
          {metrics ? (
            <div className="chart-area h-[320px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.zero_counts} layout="vertical" margin={{ top: 0, right: 24, left: 8, bottom: 0 }}>
                  <CartesianGrid horizontal={false} stroke="#edf1f5" />
                  <XAxis type="number" />
                  <YAxis dataKey="feature" type="category" width={120} tickFormatter={(value) => SHORT_LABELS[value] ?? value} />
                  <Tooltip formatter={(value) => [`${value} giá trị`, "Số lượng"]} />
                  <Bar dataKey="count" fill="#d99b45" radius={[0, 7, 7, 0]} maxBarSize={25} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <ChartLoading error={error} />
          )}
        </Panel>
      </div>
      <Panel
        title="Ma trận tương quan"
        description="Pearson correlation sau khi chuyển số 0 bất hợp lý thành NaN."
      >
        {metrics ? (
          <div className="overflow-x-auto">
            <table className="heatmap-table">
              <thead>
                <tr>
                  <th aria-label="Biến" />
                  {features.map((feature) => (
                    <th key={feature} title={feature}>{SHORT_LABELS[feature] ?? feature}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {features.map((row) => (
                  <tr key={row}>
                    <th title={row}>{SHORT_LABELS[row] ?? row}</th>
                    {features.map((column) => {
                      const value = metrics.correlation_matrix[row][column];
                      return (
                        <td key={column} style={{ backgroundColor: correlationColor(value) }} title={`${row} × ${column}`}>
                          {value?.toFixed(2) ?? "—"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-right text-[11px] text-slate-400">
              Xanh: tương quan dương · Đỏ: tương quan âm
            </p>
          </div>
        ) : (
          <ChartLoading error={error} />
        )}
      </Panel>
    </section>
  );
}

function ModelTab({
  metrics,
  error,
}: {
  metrics: EdaMetrics | null;
  error: string;
}) {
  const evaluation = metrics?.evaluation;
  const matrix = evaluation?.confusion_matrix;
  return (
    <section className="data-grid">
      <div className="mb-2">
        <p className="section-eyebrow">Đánh giá mô hình</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">
          Hiệu năng KNN trên tập kiểm tra
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          Các chỉ số được tính trên cùng tập test stratify dùng trong pipeline huấn luyện.
        </p>
      </div>
      {error && <ErrorNotice message={error} />}
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard label="Recall" value={evaluation ? formatPercent(evaluation.recall) : "—"} detail="Tỷ lệ ca dương tính được nhận diện" />
        <MetricCard label="F1-score" value={evaluation ? evaluation.f1_score.toFixed(3) : "—"} detail="Cân bằng precision và recall" />
        <MetricCard label="ROC-AUC" value={evaluation ? evaluation.roc_auc.toFixed(3) : "—"} detail="Khả năng phân biệt hai lớp" />
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Panel title="Confusion Matrix" description="Hàng là nhãn thực tế, cột là nhãn dự đoán.">
          {matrix ? (
            <div className="mx-auto max-w-[490px]">
              <div className="mb-2 grid grid-cols-[100px_1fr_1fr] gap-2 text-center text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <span />
                <span>Dự đoán 0</span>
                <span>Dự đoán 1</span>
              </div>
              {[0, 1].map((row) => (
                <div key={row} className="mb-2 grid grid-cols-[100px_1fr_1fr] items-stretch gap-2">
                  <div className="flex items-center text-xs font-medium text-slate-500">Thực tế {row}</div>
                  {[0, 1].map((column) => (
                    <div key={column} className={`matrix-cell ${row === column ? "matrix-cell-correct" : "matrix-cell-incorrect"}`}>
                      <strong>{matrix[row][column]}</strong>
                      <span>{row === column ? (row === 1 ? "Đúng dương tính" : "Đúng âm tính") : (row === 1 ? "Bỏ sót" : "Dương tính giả")}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <ChartLoading error={error} />
          )}
        </Panel>
        <Panel title="ROC Curve" description="Tỷ lệ dương tính thật so với tỷ lệ dương tính giả.">
          {metrics ? (
            <div className="chart-area h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={metrics.roc_curve} margin={{ top: 10, right: 15, left: -14, bottom: 5 }}>
                  <CartesianGrid stroke="#edf1f5" strokeDasharray="3 3" />
                  <XAxis dataKey="fpr" type="number" domain={[0, 1]} tickFormatter={(value) => Number(value).toFixed(1)} />
                  <YAxis type="number" domain={[0, 1]} tickFormatter={(value) => Number(value).toFixed(1)} />
                  <Tooltip formatter={(value) => [Number(value).toFixed(3), ""]} labelFormatter={(value) => `FPR ${Number(value).toFixed(3)}`} />
                  <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke="#cbd5e1" strokeDasharray="5 5" />
                  <Line type="monotone" dataKey="tpr" stroke="#14877b" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <ChartLoading error={error} />
          )}
        </Panel>
      </div>
    </section>
  );
}

function MetricCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <section className="metric-card">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">{value}</p>
      <p className="mt-3 text-[11px] leading-5 text-slate-400">{detail}</p>
    </section>
  );
}

function ChartLoading({ error }: { error: string }) {
  return (
    <div className="flex h-[245px] items-center justify-center gap-2 text-sm text-slate-400">
      {error ? error : <><LoaderCircle size={16} className="animate-spin" />Đang tải dữ liệu...</>}
    </div>
  );
}

function ErrorNotice({ message }: { message: string }) {
  return (
    <div className="error-notice" role="alert">
      <ShieldAlert size={17} />
      <span>{message}</span>
    </div>
  );
}
