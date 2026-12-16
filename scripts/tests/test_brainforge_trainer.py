import importlib
import sys
import unittest
import zipfile
from pathlib import Path

import numpy as np

BF_DIR = Path(__file__).resolve().parents[2] / "lab" / "brainforge"


class TestBrainForgeTrainer(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        bf_str = str(BF_DIR)
        zip_str = str(BF_DIR / "brainforge.zip")
        if zip_str not in sys.path:
            sys.path.insert(0, zip_str)
        if bf_str not in sys.path:
            sys.path.insert(0, bf_str)

    def test_zip_contains_brainforge_package(self):
        zip_path = BF_DIR / "brainforge.zip"
        with zipfile.ZipFile(zip_path) as zf:
            names = zf.namelist()
        self.assertIn("brainforge/__init__.py", names)
        mod = importlib.import_module("brainforge")
        self.assertTrue(hasattr(mod, "Backpropagation"))

    def test_dataset_excludes_gap(self):
        import trainer

        data = trainer.make_dataset(n_train=160, n_grid=200)
        x_train = data["x_train"]
        y_train = data["y_train"]
        x_grid = data["x_grid"]
        y_true = data["y_true"]
        self.assertEqual(x_train.ndim, 1)
        self.assertEqual(y_train.ndim, 1)
        self.assertEqual(x_grid.ndim, 1)
        self.assertEqual(y_true.ndim, 1)
        self.assertEqual(len(x_train), 160)
        self.assertEqual(len(x_grid), 200)
        self.assertTrue(np.all((x_train >= -10.0) & (x_train <= 10.0)))
        self.assertFalse(np.any((x_train > -3.0) & (x_train < 1.0)))
        self.assertTrue(np.allclose(y_train, np.sin(x_train)))
        self.assertTrue(np.allclose(y_true, np.sin(x_grid)))

    def test_invalid_architecture_raises(self):
        import trainer

        for bad_layers in ([], [5, 5, 5, 5], [0], [16], [3, 0], [True]):
            with self.assertRaises(ValueError):
                trainer.Trainer(layers=bad_layers)

    def test_training_and_mc_dropout_uncertainty(self):
        import trainer

        t = trainer.Trainer(layers=[5, 5, 5], dropout=0.1, lr=0.01, seed=42)
        f0 = t.step(epochs=0)
        f1 = t.step(epochs=40)
        self.assertIsInstance(f1["epoch"], int)
        self.assertIsInstance(f1["loss"], float)
        self.assertIsInstance(f1["x"], list)
        self.assertIsInstance(f1["mean"], list)
        self.assertIsInstance(f1["std"], list)
        self.assertIsInstance(f1["diverged"], bool)
        self.assertEqual(f0["epoch"], 0)
        self.assertEqual(f1["epoch"], 40)
        self.assertEqual(len(f1["x"]), 200)
        self.assertEqual(len(f1["mean"]), 200)
        self.assertEqual(len(f1["std"]), 200)
        self.assertLess(f1["loss"], f0["loss"])
        self.assertTrue(any(s > 0.0 for s in f1["std"]))
        self.assertFalse(f1["diverged"])

    def test_zero_dropout_gives_zero_std(self):
        import trainer

        t = trainer.Trainer(layers=[5, 5], dropout=0.0, lr=0.01, seed=42)
        frame = t.step(epochs=5)
        self.assertTrue(all(s == 0.0 for s in frame["std"]))
        self.assertFalse(frame["diverged"])

    def test_update_hyperparams_live(self):
        import trainer

        t = trainer.Trainer(layers=[4, 4], dropout=0.1, lr=0.01, seed=42)
        t.update_hyperparams(dropout=0.2, lr=0.005)
        frame = t.step(epochs=5)
        self.assertEqual(frame["epoch"], 5)
        self.assertFalse(frame["diverged"])
        t.update_hyperparams(dropout=0.0)
        frame_zero = t.step(epochs=5)
        self.assertTrue(all(s == 0.0 for s in frame_zero["std"]))

    def test_reset_restores_epoch_zero(self):
        import trainer

        t = trainer.Trainer(layers=[5, 5], dropout=0.1, lr=0.01, seed=42)
        t.step(epochs=10)
        reset_frame = t.reset(layers=[3, 4], dropout=0.2, lr=0.005)
        self.assertEqual(reset_frame["epoch"], 0)
        self.assertFalse(reset_frame["diverged"])
        next_frame = t.step(epochs=5)
        self.assertEqual(next_frame["epoch"], 5)

    def test_diverged_detection(self):
        import trainer

        t = trainer.Trainer(layers=[3], dropout=0.0, lr=0.01, seed=42)
        t.net.layers[1].weights.fill(np.nan)
        frame = t.step(epochs=1)
        self.assertTrue(frame["diverged"])


if __name__ == "__main__":
    unittest.main()
