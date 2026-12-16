import numpy as np

from brainforge import Backpropagation
from brainforge.layers import Dense, DropOut
from brainforge.optimizers import RMSprop


def make_dataset(n_train: int = 160, n_grid: int = 200) -> dict:
    if n_train < 2 or n_grid < 2:
        raise ValueError("n_train and n_grid must be at least 2")
    n_left = round(n_train * 7.0 / 16.0)
    n_right = n_train - n_left
    x_left = np.linspace(-10.0, -3.0, n_left, dtype=np.float64)
    x_right = np.linspace(1.0, 10.0, n_right, dtype=np.float64)
    x_train = np.concatenate([x_left, x_right]).astype(np.float64)
    y_train = np.sin(x_train).astype(np.float64)
    x_grid = np.linspace(-10.0, 10.0, n_grid, dtype=np.float64)
    y_true = np.sin(x_grid).astype(np.float64)
    return {
        "x_train": x_train,
        "y_train": y_train,
        "x_grid": x_grid,
        "y_true": y_true,
    }


def _validate_layers(layers: list[int]) -> list[int]:
    if not isinstance(layers, (list, tuple)) or not (1 <= len(layers) <= 3):
        raise ValueError("layers must contain 1 to 3 hidden layer sizes")
    parsed: list[int] = []
    for width in layers:
        if isinstance(width, bool) or not isinstance(width, (int, np.integer)):
            raise ValueError("layer widths must be integers")
        w = int(width)
        if not (1 <= w <= 15):
            raise ValueError("each hidden layer must have 1 to 15 neurons")
        parsed.append(w)
    return parsed


def _validate_dropout(dropout: float) -> float:
    if isinstance(dropout, bool) or not isinstance(dropout, (int, float, np.number)):
        raise ValueError("dropout must be a number")
    val = float(dropout)
    if not np.isfinite(val) or not (0.0 <= val < 1.0):
        raise ValueError("dropout must be in [0.0, 1.0)")
    return val


def _validate_lr(lr: float) -> float:
    if isinstance(lr, bool) or not isinstance(lr, (int, float, np.number)):
        raise ValueError("lr must be a number")
    val = float(lr)
    if not np.isfinite(val) or val <= 0.0:
        raise ValueError("lr must be positive")
    return val


class Trainer:
    def __init__(
        self,
        layers: list[int],
        dropout: float = 0.1,
        lr: float = 0.01,
        seed: int | None = None,
    ):
        self.layers_spec = _validate_layers(layers)
        self.dropout = _validate_dropout(dropout)
        self.lr = _validate_lr(lr)
        if seed is not None:
            np.random.seed(int(seed))
        self.dataset = make_dataset()
        self._x_train_scaled = (self.dataset["x_train"] / 10.0)[:, None]
        self._y_train_col = self.dataset["y_train"][:, None]
        self._x_grid_scaled = (self.dataset["x_grid"] / 10.0)[:, None]
        self.epoch = 0
        self._diverged = False
        self._batch_size = 32
        self._dropout_layers: list[DropOut] = []
        self._build_network()

    def _build_network(self) -> None:
        bf_layers = []
        self._dropout_layers = []
        for width in self.layers_spec:
            bf_layers.append(Dense(width, activation="tanh"))
            drop = DropOut(self.dropout)
            bf_layers.append(drop)
            self._dropout_layers.append(drop)
        bf_layers.append(Dense(1, activation="linear"))
        self.optimizer = RMSprop(eta=self.lr)
        self.net = Backpropagation(
            bf_layers,
            input_shape=1,
            cost="mse",
            optimizer=self.optimizer,
        )
        self.net.layers[1].weights *= 3.0

    def _set_dropout_mode(self, active: bool) -> None:
        self.net.layers.learning = active
        for layer in self._dropout_layers:
            layer.training = active

    def predict_mc(self, samples: int = 30) -> tuple[np.ndarray, np.ndarray]:
        if self.dropout == 0.0:
            self._set_dropout_mode(False)
            pred = self.net.predict(self._x_grid_scaled)[:, 0]
            return pred, np.zeros_like(pred)
        self._set_dropout_mode(True)
        preds = np.stack(
            [self.net.predict(self._x_grid_scaled)[:, 0] for _ in range(samples)],
            axis=0,
        )
        self._set_dropout_mode(False)
        return preds.mean(axis=0), preds.std(axis=0)

    def step(self, epochs: int = 5) -> dict:
        if isinstance(epochs, bool) or not isinstance(epochs, (int, np.integer)) or int(epochs) < 0:
            raise ValueError("epochs must be a non-negative integer")
        n_epochs = int(epochs)
        if n_epochs > 0 and not self._diverged:
            n_samples = len(self._x_train_scaled)
            for _ in range(n_epochs):
                perm = np.random.permutation(n_samples)
                self._set_dropout_mode(True)
                for start in range(0, n_samples, self._batch_size):
                    idx = perm[start : start + self._batch_size]
                    metrics = self.net.learn_batch(
                        self._x_train_scaled[idx],
                        self._y_train_col[idx],
                    )
                    if not np.isfinite(metrics["cost"]):
                        self._diverged = True
                        break
                self.epoch += 1
                if self._diverged:
                    break
        self._set_dropout_mode(False)
        train_preds = self.net.predict(self._x_train_scaled)
        loss = float(np.mean((train_preds - self._y_train_col) ** 2))
        mean, std = self.predict_mc(samples=30)
        if (
            not np.isfinite(loss)
            or not np.all(np.isfinite(mean))
            or not np.all(np.isfinite(std))
        ):
            self._diverged = True
        if self._diverged:
            if not np.isfinite(loss):
                loss = float("nan")
            mean = np.nan_to_num(mean, nan=0.0, posinf=0.0, neginf=0.0)
            std = np.nan_to_num(std, nan=0.0, posinf=0.0, neginf=0.0)
        return {
            "epoch": int(self.epoch),
            "loss": float(loss),
            "x": self.dataset["x_grid"].tolist(),
            "mean": mean.tolist(),
            "std": std.tolist(),
            "diverged": bool(self._diverged),
        }

    def update_hyperparams(
        self, dropout: float | None = None, lr: float | None = None
    ) -> None:
        new_dropout = _validate_dropout(dropout) if dropout is not None else None
        new_lr = _validate_lr(lr) if lr is not None else None
        if new_dropout is not None:
            self.dropout = new_dropout
            keep_prob = float(1.0 - new_dropout)
            for layer in self._dropout_layers:
                layer.dropchance = keep_prob
        if new_lr is not None:
            self.lr = new_lr
            self.optimizer.eta = new_lr

    def reset(
        self,
        layers: list[int] | None = None,
        dropout: float | None = None,
        lr: float | None = None,
    ) -> dict:
        new_layers = _validate_layers(layers) if layers is not None else self.layers_spec
        new_dropout = _validate_dropout(dropout) if dropout is not None else self.dropout
        new_lr = _validate_lr(lr) if lr is not None else self.lr
        self.layers_spec = new_layers
        self.dropout = new_dropout
        self.lr = new_lr
        self.epoch = 0
        self._diverged = False
        self._build_network()
        return self.step(epochs=0)
