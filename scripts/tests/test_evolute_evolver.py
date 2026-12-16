import importlib
import sys
import unittest
import zipfile
from pathlib import Path

import numpy as np

EV_DIR = Path(__file__).resolve().parents[2] / "lab" / "evolute"


class TestEvoluteEvolver(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        ev_str = str(EV_DIR)
        zip_str = str(EV_DIR / "evolute.zip")
        if zip_str not in sys.path:
            sys.path.insert(0, zip_str)
        if ev_str not in sys.path:
            sys.path.insert(0, ev_str)

    def test_zip_contains_evolute_package(self):
        zip_path = EV_DIR / "evolute.zip"
        with zipfile.ZipFile(zip_path) as zf:
            names = zf.namelist()
        self.assertIn("evolute/__init__.py", names)
        self.assertIn("evolute/operators/selection.py", names)
        self.assertIn("evolute/operators/mutate.py", names)
        self.assertFalse(any("__pycache__" in name for name in names))
        mod = importlib.import_module("evolute")
        self.assertTrue(hasattr(mod, "GeneticPopulation"))

    def test_presets_shape_and_range(self):
        import evolver

        self.assertEqual(set(evolver.PRESETS.keys()), {"invader", "heart", "bolt", "smiley"})
        for name, grid in evolver.PRESETS.items():
            self.assertIsInstance(grid, np.ndarray, name)
            self.assertEqual(grid.shape, (16, 16), name)
            self.assertTrue(np.issubdtype(grid.dtype, np.floating), name)
            self.assertGreaterEqual(float(grid.min()), 0.0, name)
            self.assertLessEqual(float(grid.max()), 1.0, name)
            self.assertGreater(float(grid.max()), float(grid.min()), name)

    def test_mse_decreases_over_50_generations(self):
        import evolver

        ev = evolver.Evolver(
            target=evolver.PRESETS["invader"],
            pop_size=50,
            mutation_rate=0.05,
            mutation_sigma=0.2,
            seed=42,
        )
        f0 = ev.step(generations=0)
        f50 = ev.step(generations=50)
        self.assertEqual(f0["generation"], 0)
        self.assertEqual(f50["generation"], 50)
        self.assertIsInstance(f50["best_mse"], float)
        self.assertIsInstance(f50["mean_mse"], float)
        self.assertIsInstance(f50["best"], list)
        self.assertEqual(len(f50["best"]), 256)
        self.assertTrue(all(0.0 <= v <= 1.0 for v in f50["best"]))
        self.assertLess(f50["best_mse"], f0["best_mse"])
        self.assertLessEqual(f50["best_mse"], f50["mean_mse"])

    def test_accepts_flat_target_and_clips(self):
        import evolver

        raw = np.linspace(-0.5, 1.5, 256)
        ev = evolver.Evolver(target=raw, pop_size=12, seed=7)
        self.assertEqual(float(ev._target.min()), 0.0)
        self.assertEqual(float(ev._target.max()), 1.0)
        frame = ev.step(generations=3)
        self.assertEqual(frame["generation"], 3)

    def test_set_target_resets_generation_to_zero(self):
        import evolver

        ev = evolver.Evolver(target=evolver.PRESETS["heart"], pop_size=30, seed=42)
        ev.step(generations=15)
        self.assertEqual(ev.step(generations=0)["generation"], 15)
        reset_frame = ev.set_target(evolver.PRESETS["bolt"])
        self.assertEqual(reset_frame["generation"], 0)
        next_frame = ev.step(generations=4)
        self.assertEqual(next_frame["generation"], 4)

    def test_update_hyperparams_live_and_pop_resize(self):
        import evolver

        ev = evolver.Evolver(target=evolver.PRESETS["smiley"], pop_size=20, seed=42)
        ev.step(generations=5)
        ev.update_hyperparams(mutation_rate=0.1, mutation_sigma=0.3, pop_size=40)
        self.assertEqual(ev.pop_size, 40)
        self.assertEqual(ev.pop.individuals.shape, (40, 256))
        f_grow = ev.step(generations=2)
        self.assertEqual(f_grow["generation"], 7)

        ev.update_hyperparams(pop_size=8)
        self.assertEqual(ev.pop_size, 8)
        self.assertEqual(ev.pop.individuals.shape, (8, 256))
        f_shrink = ev.step(generations=2)
        self.assertEqual(f_shrink["generation"], 9)

    def test_reset_restores_generation_zero(self):
        import evolver

        ev = evolver.Evolver(target=evolver.PRESETS["invader"], pop_size=20, seed=42)
        ev.step(generations=10)
        reset_frame = ev.reset(pop_size=12, mutation_rate=0.08, mutation_sigma=0.15)
        self.assertEqual(reset_frame["generation"], 0)
        self.assertEqual(ev.pop_size, 12)
        self.assertEqual(ev.step(generations=3)["generation"], 3)

    def test_validation_errors(self):
        import evolver

        valid_target = evolver.PRESETS["invader"]
        for bad_pop in (0, 3, 201, -5, 12.5, True, "50"):
            with self.assertRaises(ValueError):
                evolver.Evolver(target=valid_target, pop_size=bad_pop)
        for bad_rate in (-0.01, 1.01, float("nan"), float("inf"), True, "0.1"):
            with self.assertRaises(ValueError):
                evolver.Evolver(target=valid_target, mutation_rate=bad_rate)
            with self.assertRaises(ValueError):
                evolver.Evolver(target=valid_target, mutation_sigma=bad_rate)
        for bad_target in (
            np.zeros((8, 8)),
            np.zeros(100),
            np.full((16, 16), np.nan),
        ):
            with self.assertRaises(ValueError):
                evolver.Evolver(target=bad_target)

        ev = evolver.Evolver(target=valid_target, pop_size=10, seed=42)
        with self.assertRaises(ValueError):
            ev.step(generations=-1)
        with self.assertRaises(ValueError):
            ev.step(generations=True)
        with self.assertRaises(ValueError):
            ev.update_hyperparams(pop_size=2)
        with self.assertRaises(ValueError):
            ev.update_hyperparams(mutation_rate=2.0)
        with self.assertRaises(ValueError):
            ev.update_hyperparams(mutation_sigma=-0.1)


if __name__ == "__main__":
    unittest.main()
