import * as THREE from "three";

const PROGRAM_KEY = "figure-light";
const NEUTRAL = figureLight({ fill: 0xfff2e0, fillIntensity: 0.12, rim: 0xffffff, rimIntensity: 0.08 });

const uniforms = {
  figureFill: { value: new THREE.Color() },
  figureRim: { value: new THREE.Color() },
};

const DECLARATIONS = `
uniform vec3 figureFill;
uniform vec3 figureRim;
`;

const LIGHTING = `
vec3 figureAlbedo = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(0.72));
float figureWrap = clamp(dot(normal, normalize(vec3(-0.35, 0.45, 0.82))) * 0.6 + 0.4, 0.0, 1.0);
reflectedLight.indirectDiffuse += figureAlbedo * figureFill * figureWrap * figureWrap;
float figureEdge = pow(1.0 - clamp(dot(normal, geometryViewDir), 0.0, 1.0), 2.5);
float figureSky = clamp(normal.y * 0.6 + 0.5, 0.0, 1.0);
reflectedLight.indirectSpecular += figureRim * (figureAlbedo + 0.12) * figureEdge * figureSky;
`;

function figureLight({ fill, fillIntensity, rim, rimIntensity }) {
  return {
    fill: new THREE.Color(fill).multiplyScalar(fillIntensity),
    rim: new THREE.Color(rim).multiplyScalar(rimIntensity),
  };
}

export function setFigureLight(scene, settings) {
  scene.userData.figureLight = figureLight(settings);
}

function injectLight(shader) {
  shader.uniforms.figureFill = uniforms.figureFill;
  shader.uniforms.figureRim = uniforms.figureRim;
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>\n${DECLARATIONS}`)
    .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\n${LIGHTING}`);
}

function programKey() {
  return PROGRAM_KEY;
}

function selectLight(renderer, scene) {
  const light = scene.userData?.figureLight ?? NEUTRAL;
  uniforms.figureFill.value.copy(light.fill);
  uniforms.figureRim.value.copy(light.rim);
}

const POISON_EMISSIVE = 0x2a8f1f;
const POISON_INTENSITY = 0.55;

function poisonedCopy(material) {
  const copy = material.clone();
  if (copy.emissive !== undefined) {
    copy.emissive.setHex(POISON_EMISSIVE);
    copy.emissiveIntensity = POISON_INTENSITY;
  }
  return copy;
}

export function tintPoisoned(meshes, poisoned) {
  for (const mesh of meshes) {
    mesh.userData.cleanMaterial ??= mesh.material;
    if (!poisoned) {
      mesh.material = mesh.userData.cleanMaterial;
    } else if (mesh.userData.poisonedMaterial !== undefined) {
      mesh.material = mesh.userData.poisonedMaterial;
    } else {
      mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map(poisonedCopy)
        : poisonedCopy(mesh.material);
      mesh.userData.poisonedMaterial = mesh.material;
      lightFigure(mesh);
    }
  }
}

export function lightFigure(object) {
  object.traverse((node) => {
    if (!node.isMesh || !node.material) {
      return;
    }
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      if (material.isMeshStandardMaterial) {
        material.onBeforeCompile = injectLight;
        material.customProgramCacheKey = programKey;
        material.onBeforeRender = selectLight;
      }
    }
  });
  return object;
}
