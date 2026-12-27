from contextlib import asynccontextmanager
from pathlib import Path

import joblib
import pandas as pd
from fastapi import FastAPI, Request
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sklearn.metrics import confusion_matrix, f1_score, recall_score, roc_auc_score, roc_curve
from sklearn.model_selection import train_test_split

from ml_utils import (
    COLUMNS,
    RANDOM_STATE,
    TEST_SIZE,
    ZERO_AS_MISSING,
    replace_invalid_zeros,
)


PROJECT_DIR = Path(__file__).resolve().parent
DATA_PATH = PROJECT_DIR / "pima-indians-diabetes.csv"
MODEL_PATH = PROJECT_DIR / "knn_pima_model.pkl"
FRONTEND_OUT_DIR = PROJECT_DIR / "frontend" / "out"


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.model = joblib.load(MODEL_PATH)
    yield


app = FastAPI(
    title="Pima Indians Diabetes",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
    lifespan=lifespan,
)


class PatientFeatures(BaseModel):
    Pregnancies: float = Field(ge=0)
    Glucose: float = Field(ge=0)
    BloodPressure: float = Field(ge=0)
    SkinThickness: float = Field(ge=0)
    Insulin: float = Field(ge=0)
    BMI: float = Field(ge=0)
    DiabetesPedigreeFunction: float = Field(ge=0)
    Age: float = Field(ge=0)


@app.get("/eda-metrics")
def get_eda_metrics(request: Request):
    data = pd.read_csv(DATA_PATH, header=None, names=COLUMNS)
    X = data.drop(columns="Outcome")
    y = data["Outcome"]

    counts = y.value_counts().sort_index()
    outcome_distribution = [
        {
            "outcome": int(label),
            "count": int(count),
            "percentage": round(float(count / len(y) * 100), 2),
        }
        for label, count in counts.items()
    ]
    zero_counts = [
        {"feature": feature, "count": int(count)}
        for feature, count in X[ZERO_AS_MISSING].eq(0).sum().items()
    ]

    cleaned_data = replace_invalid_zeros(data)
    correlation_data = cleaned_data.corr()
    correlation_matrix = {
        row: {
            column: None if pd.isna(value) else float(value)
            for column, value in values.items()
        }
        for row, values in correlation_data.iterrows()
    }

    _, X_test, _, y_test = train_test_split(
        X,
        y,
        test_size=TEST_SIZE,
        random_state=RANDOM_STATE,
        stratify=y,
    )
    model = request.app.state.model
    predictions = model.predict(X_test)
    probabilities = model.predict_proba(X_test)[:, 1]
    false_positive_rates, true_positive_rates, _ = roc_curve(y_test, probabilities)

    return {
        "outcome_distribution": outcome_distribution,
        "zero_counts": zero_counts,
        "correlation_matrix": correlation_matrix,
        "evaluation": {
            "confusion_matrix": confusion_matrix(y_test, predictions).tolist(),
            "recall": float(recall_score(y_test, predictions)),
            "f1_score": float(f1_score(y_test, predictions)),
            "roc_auc": float(roc_auc_score(y_test, probabilities)),
        },
        "roc_curve": [
            {"fpr": float(fpr), "tpr": float(tpr)}
            for fpr, tpr in zip(false_positive_rates, true_positive_rates)
        ],
    }


@app.post("/predict")
def predict_diabetes(features: PatientFeatures, request: Request):
    patient = pd.DataFrame([features.model_dump()])
    model = request.app.state.model
    prediction = int(model.predict(patient)[0])
    probability = float(model.predict_proba(patient)[0, 1])
    return {"prediction": prediction, "probability": probability}


if not FRONTEND_OUT_DIR.is_dir():
    raise RuntimeError(
        f"Frontend export not found at {FRONTEND_OUT_DIR}. "
        "Build it with `npm run build` in pima_india/frontend first."
    )

app.mount(
    "/",
    StaticFiles(directory=FRONTEND_OUT_DIR, html=True),
    name="frontend",
)
