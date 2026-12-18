const FRONT_ROUNDED_VOWELS = new Set(["ö", "ő", "ü", "ű"]);
const BACK_VOWELS = new Set(["a", "á", "o", "ó", "u", "ú"]);
const NEUTRAL_VOWELS = new Set(["i", "í"]);
const VOWELS = new Set(["a", "á", "e", "é", "i", "í", "o", "ó", "ö", "ő", "u", "ú", "ü", "ű"]);
const T_TAKING_CONSONANTS = new Set(["j", "l", "n", "r", "s", "z"]);
const T_TAKING_DIGRAPHS = ["ly", "ny", "sz", "zs"];
const LINKING_DIGRAPHS = ["dzs", "cs", "dz"];

function splitParenthesis(name) {
  const trimmed = name.trimEnd();
  const trailing = name.slice(trimmed.length);
  if (!trimmed.endsWith(")")) {
    return [name, ""];
  }
  const index = trimmed.lastIndexOf(" (");
  if (index <= 0) {
    return [name, ""];
  }
  return [trimmed.slice(0, index), `${trimmed.slice(index)}${trailing}`];
}

function harmony(word) {
  const lower = word.toLowerCase();
  const vowels = [...lower].filter((char) => VOWELS.has(char));
  for (let index = vowels.length - 1; index >= 0; index -= 1) {
    const vowel = vowels[index];
    if (NEUTRAL_VOWELS.has(vowel)) {
      continue;
    }
    if (FRONT_ROUNDED_VOWELS.has(vowel)) {
      return "front-rounded";
    }
    if (BACK_VOWELS.has(vowel)) {
      return "back";
    }
    return "front";
  }
  return "front";
}

function inflectLastWord(text, inflect) {
  const trimmed = text.trimEnd();
  const trailing = text.slice(trimmed.length);
  const split = trimmed.lastIndexOf(" ");
  const prefix = split < 0 ? "" : trimmed.slice(0, split + 1);
  const word = split < 0 ? trimmed : trimmed.slice(split + 1);
  return `${prefix}${inflect(word)}${trailing}`;
}

function applyCase(name, transform) {
  if (typeof name !== "string" || name.length === 0) {
    return name;
  }
  const [base, suffix] = splitParenthesis(name);
  return `${inflectLastWord(base, transform)}${suffix}`;
}

function accusativeWord(word) {
  if (word.length === 0) {
    return word;
  }
  const lower = word.toLowerCase();
  const last = lower.slice(-1);
  if (last === "a") {
    return `${word.slice(0, -1)}át`;
  }
  if (last === "e") {
    return `${word.slice(0, -1)}ét`;
  }
  if (VOWELS.has(last)) {
    return `${word}t`;
  }
  const linkingDigraph = LINKING_DIGRAPHS.some((digraph) => lower.endsWith(digraph));
  if (!linkingDigraph) {
    if (T_TAKING_DIGRAPHS.some((digraph) => lower.endsWith(digraph))) {
      return `${word}t`;
    }
    if (T_TAKING_CONSONANTS.has(last)) {
      return `${word}t`;
    }
  }
  const kind = harmony(word);
  const linking = kind === "back" ? "o" : kind === "front-rounded" ? "ö" : "e";
  return `${word}${linking}t`;
}

function sublativeWord(word) {
  if (word.length === 0) {
    return word;
  }
  const last = word.toLowerCase().slice(-1);
  if (last === "a") {
    return `${word.slice(0, -1)}ára`;
  }
  if (last === "e") {
    return `${word.slice(0, -1)}ére`;
  }
  return `${word}${harmony(word) === "back" ? "ra" : "re"}`;
}

export function accusative(name) {
  return applyCase(name, accusativeWord);
}

export function sublative(name) {
  return applyCase(name, sublativeWord);
}
