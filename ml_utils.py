import numpy as np
import pandas as pd
from sklearn.impute import SimpleImputer
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer, StandardScaler


COLUMNS = [
    "Pregnancies",
    "Glucose",
    "BloodPressure",
    "SkinThickness",
    "Insulin",
    "BMI",
    "DiabetesPedigreeFunction",
    "Age",
    "Outcome",
]
ZERO_AS_MISSING = ["Glucose", "BloodPressure", "SkinThickness", "Insulin", "BMI"]
K_VALUES = [3, 5, 7, 11]
TEST_SIZE = 0.2
RANDOM_STATE = 42


def replace_invalid_zeros(features: pd.DataFrame) -> pd.DataFrame:
    cleaned = features.copy()
    for feature in ZERO_AS_MISSING:
        cleaned[feature] = cleaned[feature].replace(0, np.nan)
    return cleaned


def build_knn_pipeline() -> Pipeline:
    return Pipeline(
        steps=[
            (
                "zero_to_nan",
                FunctionTransformer(
                    replace_invalid_zeros,
                    feature_names_out="one-to-one",
                ),
            ),
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
            ("knn", KNeighborsClassifier()),
        ]
    )
