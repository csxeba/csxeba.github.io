import numpy as np

from evolute import GeneticPopulation
from evolute.evaluation import SimpleFitness
from evolute.initialization import UniformRandom
from evolute.operators import Elitism, Operators, RandomPickMate
from evolute.operators.mutate import MutationBase

GRID_SIZE = 16
LOCI = GRID_SIZE * GRID_SIZE
MIN_POP_SIZE = 4
MAX_POP_SIZE = 200
MAX_SIGMA = 1.0


def _parse_preset(rows: list[str]) -> np.ndarray:
    char_map = {".": 0.0, "+": 0.5, "#": 1.0}
    grid = np.array([[char_map[ch] for ch in row] for row in rows], dtype=np.float64)
    if grid.shape != (GRID_SIZE, GRID_SIZE):
        raise ValueError("Preset must have shape (16, 16)")
    return grid


PRESETS: dict[str, np.ndarray] = {
    "invader": _parse_preset(
        [
            "................",
            "................",
            "................",
            "....#......#....",
            ".....#....#.....",
            "....########....",
            "...##.####.##...",
            "..############..",
            "..#.########.#..",
            "..#.#......#.#..",
            ".....##..##.....",
            "....#......#....",
            "...#........#...",
            "................",
            "................",
            "................",
        ]
    ),
    "heart": _parse_preset(
        [
            "................",
            "................",
            "...###....###...",
            "..#####..#####..",
            ".######..######.",
            ".##############.",
            ".##############.",
            ".##############.",
            "..############..",
            "...##########...",
            "....########....",
            ".....######.....",
            "......####......",
            ".......##.......",
            "................",
            "................",
        ]
    ),
    "bolt": _parse_preset(
        [
            "................",
            ".........####...",
            "........####....",
            ".......####.....",
            "......####......",
            ".....####.......",
            "....#########...",
            "....########....",
            "........####....",
            ".......####.....",
            "......####......",
            ".....####.......",
            "....###.........",
            "...##...........",
            "..#.............",
            "................",
        ]
    ),
    "smiley": _parse_preset(
        [
            "................",
            ".....######.....",
            "...##########...",
            "..############..",
            "..############..",
            ".####..##..####.",
            ".####..##..####.",
            ".##############.",
            ".##############.",
            ".###.######.###.",
            ".####.####.####.",
            "..###......###..",
            "..############..",
            "...##########...",
            ".....######.....",
            "................",
        ]
    ),
}


def _validate_target(target) -> np.ndarray:
    try:
        arr = np.asarray(target, dtype=np.float64)
    except (TypeError, ValueError) as exc:
        raise ValueError("target must be numeric") from exc
    if not (
        (arr.ndim == 2 and arr.shape == (GRID_SIZE, GRID_SIZE))
        or (arr.ndim == 1 and arr.shape == (LOCI,))
    ):
        raise ValueError("target must have shape (16, 16) or (256,)")
    if not np.all(np.isfinite(arr)):
        raise ValueError("target values must be finite")
    return np.clip(arr.reshape(LOCI).astype(np.float64, copy=True), 0.0, 1.0)


def _validate_pop_size(pop_size: int) -> int:
    if isinstance(pop_size, bool) or not isinstance(pop_size, (int, np.integer)):
        raise ValueError("pop_size must be an integer")
    val = int(pop_size)
    if not (MIN_POP_SIZE <= val <= MAX_POP_SIZE):
        raise ValueError(f"pop_size must be in [{MIN_POP_SIZE}, {MAX_POP_SIZE}]")
    return val


def _validate_rate(value: float, name: str, max_val: float = 1.0) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float, np.number)):
        raise ValueError(f"{name} must be a number")
    val = float(value)
    if not np.isfinite(val) or not (0.0 <= val <= max_val):
        raise ValueError(f"{name} must be in [0.0, {max_val}]")
    return val


def _mse_fitness(ind: np.ndarray, target: np.ndarray) -> float:
    diff = np.clip(ind, 0.0, 1.0) - target
    return float(np.mean(diff * diff))


class ClippedGaussianMutation(MutationBase):
    def __init__(self, rate: float = 0.05, sigma: float = 0.2):
        super().__init__(rate)
        self.sigma = sigma

    def set_sigma(self, sigma: float) -> None:
        self.sigma = sigma

    def apply(self, individuals: np.ndarray, inplace: bool = False) -> np.ndarray:
        if self.rate == 0.0 or self.sigma == 0.0:
            self.mask = np.zeros(len(individuals), dtype=bool)
            return individuals if inplace else individuals.copy()
        mask = np.random.uniform(size=individuals.shape) < self.rate
        self.mask = np.any(mask, axis=1)
        noise = np.random.normal(loc=0.0, scale=self.sigma, size=int(mask.sum()))
        if inplace:
            individuals[mask] += noise
            np.clip(individuals, 0.0, 1.0, out=individuals)
            return individuals
        mutants = individuals.copy()
        mutants[mask] += noise
        np.clip(mutants, 0.0, 1.0, out=mutants)
        return mutants


class ElitistGeneticPopulation(GeneticPopulation):
    def epoch(self, force_update: bool = False, verbosity: int = 1, **fitness_kw) -> None:
        if self.fitnesses is None:
            self._initialize(verbosity, **fitness_kw)
        self.operators.selection(self.individuals, self.fitnesses, inplace=True)
        offspring_mask = self.operators.selection.mask
        survivors = self.individuals[~offspring_mask].copy()
        self.individuals = self.operators.mutation(self.individuals, inplace=False)
        self.individuals[~offspring_mask] = survivors
        self.operators.mutation.mask[~offspring_mask] = False
        np.clip(self.individuals, 0.0, 1.0, out=self.individuals)
        self.update(force_update, verbose=verbosity, **fitness_kw)
        self.age += 1


class Evolver:
    def __init__(
        self,
        target,
        pop_size: int = 50,
        mutation_rate: float = 0.05,
        mutation_sigma: float = 0.2,
        seed: int | None = None,
    ):
        self._target = _validate_target(target)
        self.pop_size = _validate_pop_size(pop_size)
        self.mutation_rate = _validate_rate(mutation_rate, "mutation_rate")
        self.mutation_sigma = _validate_rate(mutation_sigma, "mutation_sigma", MAX_SIGMA)
        if seed is not None:
            if isinstance(seed, bool) or not isinstance(seed, (int, np.integer)):
                raise ValueError("seed must be an integer or None")
            np.random.seed(int(seed))
        self._build_population()

    def _build_population(self) -> None:
        self._mutate_op = ClippedGaussianMutation(
            rate=self.mutation_rate,
            sigma=self.mutation_sigma,
        )
        self._selection_op = Elitism(selection_rate=0.5, exclude_self_mating=True)
        self._mate_op = RandomPickMate()
        self._operators = Operators(
            selection_op=self._selection_op,
            mutate_op=self._mutate_op,
            mate_op=self._mate_op,
        )
        self._fitness_wrapper = SimpleFitness(
            _mse_fitness,
            constants={"target": self._target},
        )
        self.pop = ElitistGeneticPopulation(
            loci=LOCI,
            fitness_wrapper=self._fitness_wrapper,
            limit=self.pop_size,
            operators=self._operators,
            initializer=UniformRandom(0.0, 1.0),
        )
        self.pop._initialize(verbosity=0)

    def _snapshot(self) -> dict:
        best = np.clip(self.pop.get_best(), 0.0, 1.0)
        return {
            "generation": int(self.pop.age),
            "best_mse": float(self.pop.fitnesses.min()),
            "mean_mse": float(self.pop.fitnesses.mean()),
            "best": best.tolist(),
        }

    def step(self, generations: int = 1) -> dict:
        if isinstance(generations, bool) or not isinstance(generations, (int, np.integer)) or int(generations) < 0:
            raise ValueError("generations must be a non-negative integer")
        n_gen = int(generations)
        for _ in range(n_gen):
            self.pop.epoch(verbosity=0)
        return self._snapshot()

    def update_hyperparams(
        self,
        mutation_rate: float | None = None,
        mutation_sigma: float | None = None,
        pop_size: int | None = None,
    ) -> None:
        new_rate = (
            _validate_rate(mutation_rate, "mutation_rate")
            if mutation_rate is not None
            else None
        )
        new_sigma = (
            _validate_rate(mutation_sigma, "mutation_sigma", MAX_SIGMA)
            if mutation_sigma is not None
            else None
        )
        new_pop_size = _validate_pop_size(pop_size) if pop_size is not None else None

        if new_rate is not None:
            self.mutation_rate = new_rate
            self._mutate_op.set_rate(new_rate)
        if new_sigma is not None:
            self.mutation_sigma = new_sigma
            self._mutate_op.set_sigma(new_sigma)
        if new_pop_size is not None and new_pop_size != self.pop_size:
            if new_pop_size < self.pop_size:
                order = np.argsort(self.pop.fitnesses)[:new_pop_size]
                self.pop.individuals = self.pop.individuals[order].copy()
                self.pop.fitnesses = self.pop.fitnesses[order].copy()
            else:
                extra = new_pop_size - self.pop_size
                extra_inds = np.clip(
                    self.pop.initializer.initialize(extra, self.pop.loci),
                    0.0,
                    1.0,
                )
                extra_fits = np.array(
                    [self.pop.fitness(ind) for ind in extra_inds],
                    dtype=np.float64,
                )
                self.pop.individuals = np.concatenate(
                    [self.pop.individuals, extra_inds],
                    axis=0,
                )
                self.pop.fitnesses = np.concatenate(
                    [self.pop.fitnesses, extra_fits],
                    axis=0,
                )
            self.pop.limit = new_pop_size
            self.pop_size = new_pop_size
            self.pop.champion = int(np.argmin(self.pop.fitnesses))

    def set_target(self, target) -> dict:
        self._target = _validate_target(target)
        self._build_population()
        return self.step(generations=0)

    def reset(
        self,
        pop_size: int | None = None,
        mutation_rate: float | None = None,
        mutation_sigma: float | None = None,
    ) -> dict:
        new_pop_size = _validate_pop_size(pop_size) if pop_size is not None else self.pop_size
        new_rate = (
            _validate_rate(mutation_rate, "mutation_rate")
            if mutation_rate is not None
            else self.mutation_rate
        )
        new_sigma = (
            _validate_rate(mutation_sigma, "mutation_sigma", MAX_SIGMA)
            if mutation_sigma is not None
            else self.mutation_sigma
        )
        self.pop_size = new_pop_size
        self.mutation_rate = new_rate
        self.mutation_sigma = new_sigma
        self._build_population()
        return self.step(generations=0)
