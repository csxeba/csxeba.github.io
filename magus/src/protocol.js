export const PROTOCOL_VERSION = "0.10.0";

const ANNOTATIONS = new Set(["$schema", "$id", "$defs", "title", "description"]);
const SHOWN_ERRORS = 3;
const DEFS_PREFIX = "#/$defs/";

function typeMatches(type, value) {
  if (type === "null") {
    return value === null;
  }
  if (type === "integer") {
    return Number.isInteger(value);
  }
  if (type === "number") {
    return typeof value === "number" && Number.isFinite(value);
  }
  if (type === "array") {
    return Array.isArray(value);
  }
  if (type === "object") {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }
  return typeof value === type;
}

function sameValue(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function resolve(root, reference, registry) {
  if (reference.startsWith("#")) {
    if (!reference.startsWith(DEFS_PREFIX)) {
      throw new Error(`Nem támogatott sémahivatkozás: ${reference}`);
    }
    const target = root.$defs?.[reference.slice(DEFS_PREFIX.length)];
    if (target === undefined) {
      throw new Error(`Ismeretlen sémahivatkozás: ${reference}`);
    }
    return [target, root];
  }
  const [file, fragment] = reference.split("#");
  if (fragment === undefined || !fragment.startsWith("/$defs/")) {
    throw new Error(`Nem támogatott sémahivatkozás: ${reference}`);
  }
  const document = Object.hasOwn(registry, file) ? registry[file] : undefined;
  if (document === undefined) {
    throw new Error(`Ismeretlen sémahivatkozás: ${reference}`);
  }
  const target = document.$defs?.[fragment.slice("/$defs/".length)];
  if (target === undefined) {
    throw new Error(`Ismeretlen sémahivatkozás: ${reference}`);
  }
  return [target, document];
}

function isObject(value) {
  return typeMatches("object", value);
}

const KEYWORDS = {
  $ref(root, schema, value, path, errors, registry) {
    const [target, targetRoot] = resolve(root, schema.$ref, registry);
    check(targetRoot, target, value, path, errors, registry);
  },
  type() {},
  const(root, schema, value, path, errors) {
    if (!sameValue(schema.const, value)) {
      errors.push(`${path}: az érték nem megengedett`);
    }
  },
  enum(root, schema, value, path, errors) {
    if (!schema.enum.some((option) => sameValue(option, value))) {
      errors.push(`${path}: az érték nem megengedett`);
    }
  },
  minimum(root, schema, value, path, errors) {
    if (typeof value === "number" && value < schema.minimum) {
      errors.push(`${path}: az érték kisebb, mint ${schema.minimum}`);
    }
  },
  maximum(root, schema, value, path, errors) {
    if (typeof value === "number" && value > schema.maximum) {
      errors.push(`${path}: az érték nagyobb, mint ${schema.maximum}`);
    }
  },
  minLength(root, schema, value, path, errors) {
    if (typeof value === "string" && value.length < schema.minLength) {
      errors.push(`${path}: az érték túl rövid`);
    }
  },
  pattern(root, schema, value, path, errors) {
    if (typeof value === "string" && !new RegExp(schema.pattern, "u").test(value)) {
      errors.push(`${path}: az érték alakja nem megfelelő`);
    }
  },
  required(root, schema, value, path, errors) {
    if (!isObject(value)) {
      return;
    }
    for (const name of schema.required) {
      if (!Object.hasOwn(value, name)) {
        errors.push(`${path}: hiányzó mező: ${name}`);
      }
    }
  },
  properties(root, schema, value, path, errors, registry) {
    if (!isObject(value)) {
      return;
    }
    for (const [name, child] of Object.entries(schema.properties)) {
      if (Object.hasOwn(value, name)) {
        check(root, child, value[name], `${path}.${name}`, errors, registry);
      }
    }
  },
  additionalProperties(root, schema, value, path, errors, registry) {
    if (!isObject(value)) {
      return;
    }
    const known = schema.properties ?? {};
    for (const name of Object.keys(value)) {
      if (Object.hasOwn(known, name)) {
        continue;
      }
      if (schema.additionalProperties === false) {
        errors.push(`${path}: ismeretlen mező: ${name}`);
      } else {
        check(root, schema.additionalProperties, value[name], `${path}.${name}`, errors, registry);
      }
    }
  },
  maxProperties(root, schema, value, path, errors) {
    if (isObject(value) && Object.keys(value).length > schema.maxProperties) {
      errors.push(`${path}: túl sok mező`);
    }
  },
  minProperties(root, schema, value, path, errors) {
    if (isObject(value) && Object.keys(value).length < schema.minProperties) {
      errors.push(`${path}: túl kevés mező`);
    }
  },
  propertyNames(root, schema, value, path, errors, registry) {
    if (!isObject(value)) {
      return;
    }
    for (const name of Object.keys(value)) {
      check(root, schema.propertyNames, name, `${path}.${name}`, errors, registry);
    }
  },
  prefixItems(root, schema, value, path, errors, registry) {
    if (!Array.isArray(value)) {
      return;
    }
    schema.prefixItems.forEach((child, index) => {
      if (index < value.length) {
        check(root, child, value[index], `${path}[${index}]`, errors, registry);
      }
    });
  },
  items(root, schema, value, path, errors, registry) {
    if (!Array.isArray(value)) {
      return;
    }
    const start = schema.prefixItems?.length ?? 0;
    for (let index = start; index < value.length; index += 1) {
      if (schema.items === false) {
        errors.push(`${path}: túl sok elem`);
        return;
      }
      check(root, schema.items, value[index], `${path}[${index}]`, errors, registry);
    }
  },
  minItems(root, schema, value, path, errors) {
    if (Array.isArray(value) && value.length < schema.minItems) {
      errors.push(`${path}: túl kevés elem`);
    }
  },
  maxItems(root, schema, value, path, errors) {
    if (Array.isArray(value) && value.length > schema.maxItems) {
      errors.push(`${path}: túl sok elem`);
    }
  },
  oneOf(root, schema, value, path, errors, registry) {
    const matching = schema.oneOf.filter((child) => {
      const probe = [];
      check(root, child, value, path, probe, registry);
      return probe.length === 0;
    });
    if (matching.length !== 1) {
      errors.push(`${path}: nem pontosan egy változatnak felel meg`);
    }
  },
  allOf(root, schema, value, path, errors, registry) {
    for (const child of schema.allOf) {
      check(root, child, value, path, errors, registry);
    }
  },
  if(root, schema, value, path, errors, registry) {
    const probe = [];
    check(root, schema.if, value, path, probe, registry);
    if (probe.length === 0 && schema.then !== undefined) {
      check(root, schema.then, value, path, errors, registry);
    }
  },
  then() {},
};

function check(root, schema, value, path, errors, registry) {
  for (const keyword of Object.keys(schema)) {
    if (!supportsKeyword(keyword)) {
      throw new Error(`Nem támogatott sémakulcsszó: ${keyword}`);
    }
  }
  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((type) => typeMatches(type, value))) {
      errors.push(`${path}: a típus nem ${types.join(" / ")}`);
      return;
    }
  }
  for (const keyword of Object.keys(schema)) {
    if (!ANNOTATIONS.has(keyword)) {
      KEYWORDS[keyword](root, schema, value, path, errors, registry);
    }
  }
}

export function supportsKeyword(keyword) {
  return ANNOTATIONS.has(keyword) || Object.hasOwn(KEYWORDS, keyword);
}

export function validate(schema, value, registry = {}) {
  const errors = [];
  check(schema, schema, value, "$", errors, registry);
  return errors;
}

export function checkFightResponse(schema, response) {
  const version = isObject(response) ? response.protocolVersion : undefined;
  if (version !== PROTOCOL_VERSION) {
    const shown = typeof version === "string" ? version : "nincs megadva";
    throw new Error(
      `Nem támogatott protokollverzió: ${shown} (a kliens a ${PROTOCOL_VERSION} verziót ismeri).`,
    );
  }
  const errors = validate(schema, response);
  if (errors.length > 0) {
    const rest = errors.length > SHOWN_ERRORS ? ` (és további ${errors.length - SHOWN_ERRORS} hiba)` : "";
    throw new Error(
      `A harc adatai nem felelnek meg a protokollsémának: ${errors.slice(0, SHOWN_ERRORS).join("; ")}${rest}.`,
    );
  }
  return response;
}
