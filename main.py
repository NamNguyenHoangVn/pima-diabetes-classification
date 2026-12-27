from pathlib import Path

import joblib
import pandas as pd
from sklearn.metrics import (
    confusion_matrix,
    f1_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import (
    GridSearchCV,
    StratifiedKFold,
    train_test_split,
)
from ml_utils import (
    COLUMNS,
    K_VALUES,
    RANDOM_STATE,
    TEST_SIZE,
    ZERO_AS_MISSING,
    build_knn_pipeline,
)


def main():
    project_dir = Path(__file__).resolve().parent
    data_path = project_dir / "pima-indians-diabetes.csv"
    data = pd.read_csv(data_path, header=None, names=COLUMNS)

    X = data.drop(columns="Outcome")
    y = data["Outcome"]

    print("Outcome distribution:")
    print(y.value_counts().sort_index().to_string())
    print("\nZero values in biological columns:")
    print(X[ZERO_AS_MISSING].eq(0).sum().to_string())

    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=TEST_SIZE,
        random_state=RANDOM_STATE,
        stratify=y,
    )

    pipeline = build_knn_pipeline()
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
    search = GridSearchCV(
        estimator=pipeline,
        param_grid={"knn__n_neighbors": K_VALUES},
        scoring="roc_auc",
        cv=cv,
        n_jobs=-1,
    )
    search.fit(X_train, y_train)

    print("\nCross-validation ROC-AUC by k:")
    for k, score in zip(
        search.cv_results_["param_knn__n_neighbors"],
        search.cv_results_["mean_test_score"],
    ):
        print(f"k={k}: {score:.3f}")
    print(f"Best k: {search.best_params_['knn__n_neighbors']}")

    best_model = search.best_estimator_
    predictions = best_model.predict(X_test)
    probabilities = best_model.predict_proba(X_test)[:, 1]

    print("\nTest confusion matrix:")
    print(confusion_matrix(y_test, predictions))
    print(f"Recall: {recall_score(y_test, predictions):.3f}")
    print(f"F1-score: {f1_score(y_test, predictions):.3f}")
    print(f"ROC-AUC: {roc_auc_score(y_test, probabilities):.3f}")

    model_path = project_dir / "knn_pima_model.pkl"
    joblib.dump(best_model, model_path)
    print(f"Saved model to: {model_path}")


if __name__ == "__main__":
    main()