# Figure set contract

The game draws every character from one figure set: `client-web/assets/figures/quaternius/` with a `manifest.json` and GLB files, built by `client-web/tools/figures/quaternius/build.py`. Props and level pieces stay in `client-web/assets/3d/`. `client-web/figurak.html` shows the characters with every clip, light and look.

New characters are made by modifying and extending this set (outfits, armour, hair, colours, clips). The Quaternius heads and faces are kept; human faces are not modelled from scratch. The `aquir` is the only figure modelled entirely by code.

## manifest.json

```json
{
  "id": "quaternius",
  "label": "Quaternius-készlet, átdolgozva",
  "figureScale": 0.6,
  "defaultCharacter": "knight",
  "characters": { "knight": "characters/knight.glb" },
  "clips": {
    "Idle_A": { "file": "animations/clips.glb", "clip": "Idle_A" },
    "Cast_Bolt": { "file": "animations/clips.glb", "clip": "Cast_Bolt", "release": 0.45 },
    "Melee_1H_Attack_Chop": { "file": "animations/clips.glb", "clip": "Melee_1H_Attack_Chop", "impact": 0.5 }
  },
  "models": { "sword": "models/sword.glb" },
  "looks": {
    "knight": {
      "colors": ["skin", "hair", "cloth_a", "cloth_b", "leather", "metal"],
      "parts": {
        "hair": { "default": "short", "options": { "none": [], "short": ["hair_short"], "long": ["hair_long"] } },
        "headwear": { "default": "none", "options": { "none": [], "helm": ["head_helm"] } },
        "armor": { "default": "mail", "options": { "cloth": [], "leather": ["armor_leather"], "mail": ["armor_mail"] } }
      }
    }
  }
}
```

- Paths are relative to the set folder. `file` + `clip` name an animation in a GLB; several contract names may use the same animation.
- `release` (0..1, share of the clip) is when an arrow, a thrown weapon or a spell leaves the hand. `impact` is when a melee blow lands. Both are measured on the finished clip, not guessed.
- `stride` is required for `Walking_A`, `Running_A`, `Running_HoldingBow` and `Sneaking`: the distance in scene units (cells, after `figureScale`) that the planted feet cover in one loop, measured on the finished clip. The client sets the playback speed from it, so feet do not slide.
- `figureScale` scales the GLB so that an average man is about 1.08 units tall in the scene (1 cell = 1 unit, a wall is 1 unit, a door frame 1.2). `defaultCharacter` is drawn for an unknown character key.

## Characters

Required keys: `knight` (Arvil, warrior, mail), `barbarian` (Dorn, warrior, mail, mace), `ranger` (Kerreg, headhunter, hardened leather, dagger and throwing dagger; also a castle guard with a short bow), `rogue` (Selra, half-elf woman, longbow, leather), `rogue_hooded` (castle guard with a short sword, leather), `mage` (Aschar, fire mage, scale armour under a robe, longsword and long dagger), `princess` (Elara, the kidnapped noblewoman), `mortel` (clan headhunter, masked, two sequor), `brigand` (man, light fighter: guard, mercenary, smuggler, thief, bard), `scout` (woman, light fighter; the `rogue` GLB with round ears and no quiver), `shieldmaiden` (woman, warrior, mail with surcoat), `sorceress` (woman, mage or scholar priestess, quilted coat under a robe), `skeleton_warrior`, `skeleton_rogue`, `skeleton_mage`, `skeleton_minion`, `aquir` (an inhuman ancient, not built by `build.py`, see below). Several keys may name the same GLB when only the default options of their `looks` differ; the colours stored in the GLB are then common.

- Y up, facing +Z, feet on y = 0, origin between the feet, rest pose is a T-pose or an A-pose.
- One skin per GLB. All characters share bone names and rest orientation, so one clip file drives them all.
- Bones named exactly `handslot.r`, `handslot.l`, `chest`, `head` must exist (three.js strips the dot). The hand slots are at the palm: a weapon is added to the slot with the blade or shaft along the slot's local +Y (thumb side) and its grip at the origin, so every weapon model fits every character.
- Materials that can be recoloured are named `skin`, `hair`, `cloth_a`, `cloth_b`, `leather`, `metal`. The client replaces `material.color` with the chosen colour, and the texture is multiplied by it, so the texture must be light and near neutral. `looks.<character>.defaults` may list the colours the materials start with, for the character editor. Other materials may have any name.
- Optional pieces are separate skinned meshes, with the node names listed in `looks`. Everything not listed is always visible. A part may have `"hides": { "<option>": ["<part>", ...] }`: while that option is worn, all nodes of the named parts are hidden (a hood hides the hair). Body surfaces under a worn part must not poke through it.
- Budget: at most 14,000 triangles visible per character, at most 8 materials, textures at most 512 px (1024 for one body atlas), whole set at most 12 MiB. No `KHR_draco`, no `meshopt`, no KTX2 (no decoders are vendored). WebP and JPEG textures are allowed.

## Slots

| Slot | Options | Characters |
|---|---|---|
| `hair` | men: `none`, `buzz`, `short`, `long`; women: `none`, `buzz`, `buns`, `long` | all humans (`mortel` has no `long`) |
| `beard` | `none`, `full`, `short` (trimmed), `moustache` | men, except `mortel` |
| `headwear` | `none`, `hood`, `coif`, `helm`, `kettle`, `cap` (soft felt cap; the hair stays visible under its edge) | all humans except `princess` and `mortel`, which have their own lists |
| `armor` | `cloth`, `leather`, `mail`; also `scale` on `mage` and `sorceress` | all humans except `princess` (`gown`) and `mortel` (no `mail`) |
| `cloak` | `none`, `short`; also `fur` on `barbarian`; `mage` has `none`, `robe`; `sorceress` has `none`, `robe`, `short` | all humans |
| `ears` | `round`, `elf` | `rogue`, `scout` |
| `quiver` | `none`, `worn` | `rogue`, `scout` |

`mortel` also has `mask` and `sash`. The skeletons have `headwear`, `armor` and `cloak` with their own lists. `aquir` has only `cloak`: `none`, `tattered`. The manifest is the authority for the node names and defaults.

## Aquir

`node client-web/tools/build-aquir.mjs` generates `characters/aquir.glb` and registers it in the manifest. It takes the bones from `characters/skeleton.glb`, so run it again after `build.py`, which rewrites the manifest of the whole set. `client-web/test/aquir-figure.test.mjs` fails when the shipped file differs from what the script makes.

- The bone names and rest rotations are those of the set; only the neck, forearm and finger bones are longer, and the `Rig` node is scaled up. Every clip therefore works unchanged.
- It hovers: the legs hang from the `skirt_*` bones and end above the floor, so the rule „feet on y = 0” does not apply, but nothing may reach below the floor in any clip. Lying clips still put the body on the ground.
- It has vertex colours instead of textures. `skin`, `cloth_a`, `cloth_b` and `metal` can be recoloured; `bone`, `eyes` and `rune` are fixed.
- The runes on its cloak are the glyphs of `client-web/src/runes-model.js`.

## Shared textures

The images are not embedded in the GLB files. The builder writes each atlas once to `textures/` in the set folder, and every GLB refers to it by a relative URI (`../textures/figure_male.webp`):

- `figure_male.webp`, `figure_male_normal.webp`: all male characters and the skeletons
- `figure_female.webp`, `figure_female_normal.webp`: all female characters
- `models.webp`, `models_normal.webp`: weapon models

A GLB therefore works only inside the set folder. Every file loads its images from the same URL, so the browser cache serves them after one download.

## Clips

`loop` clips are seamless and in place. `scrub` clips are played by the event tween from 0 to 1 and end near the idle pose unless noted. The root does not travel.

| Name | Mode | Use |
|---|---|---|
| Idle_A | loop | standing, weapon in hand, relaxed combat readiness |
| Melee_2H_Idle | loop | the same with a two-handed weapon |
| Ranged_Bow_Idle | loop | bow in the left hand, right hand free |
| Walking_A, Running_A | loop | walk, run |
| Running_HoldingBow | loop | run with a bow |
| Crouching, Sneaking | loop | crouched wait, crouched walk |
| Interact, PickUp, Use_Item | scrub | open or manipulate; pick up from the floor; drink with the left hand |
| Throw | scrub | overhand throw with the right hand, `release` |
| Melee_1H_Attack_Chop, Melee_1H_Attack_Slice_Diagonal, Melee_1H_Attack_Stab | scrub | one-handed blows, right hand, `impact` |
| Melee_2H_Attack_Chop, Melee_2H_Attack_Stab | scrub | two-handed blows, `impact` |
| Melee_Dualwield_Attack_Chop | scrub | right-hand blow with a weapon in both hands, `impact` |
| Melee_Dualwield_Attack_Slice | scrub | left-hand blow with a weapon in both hands, `impact` |
| Melee_Block | scrub | parry of one blow |
| Melee_Blocking | loop | guard stance |
| Hit_A | scrub | being hit |
| Death_A | scrub | falls and stays down; ends lying |
| Lie_Down | scrub | collapses unconscious; ends lying |
| Lie_Idle | loop | lies still; matches the end of Lie_Down |
| Lie_StandUp | scrub | gets up |
| Sit_Chair_Idle | loop | sits; the seat is about 0.42 of body height minus the lower leg, feet on the floor |
| Ranged_Bow_Draw | scrub | raises and draws; ends in the aiming pose |
| Ranged_Bow_Aiming_Idle | loop | full draw held |
| Ranged_Bow_Release | scrub | draws from idle, looses at `release`, lowers the bow |
| Cast_Charge | loop | gathers power, both hands or the left hand active, weapon stays in the right hand |
| Cast_Bolt | scrub | throws the spell forward at a target, `release` |
| Cast_Area | scrub | large two-armed gesture for burst, zone and line spells, `release` |
| Cast_Self | scrub | spell on oneself, hand to chest or raised, `release` |
| Cast_Touch | scrub | reaches out and touches a neighbour, `release` |
| Meditate | loop | sits cross-legged or kneels, still |
| Pray | loop | kneels on one knee, head bowed |

Durations on screen: move step 450 ms walking and 300 ms running per cell, attack 800 ms (ranged 1000 ms), cast 1200 ms, hit 450 ms, death 1100 ms. A scrub clip is stretched to this time, so its phases must read well at this speed.

## Weapon models

`models` may override any weapon of `assets/3d/manifest.json`: `sword`, `dagger`, `rapier`, `axe`, `mace`, `warhammer`, `club`, `staff`, `bow`, `arrow`, `mug`. Needed in the scene: `sword`, `dagger`, `mace`, `bow`, `arrow`, `mug`. Units are those of the set's characters, blade or shaft along +Y, grip at the origin. The bow's belly and string follow the KayKit `bow_withString.gltf` orientation, because the client turns the bow by 180° around Z. The arrow follows `arrow_bow.gltf`.

## Armour pieces

Armours with their own shape are not part of a character. They live in `client-web/assets/armors/`, one GLB per armour and fit (`male`, `female`), with a `manifest.json`; `node client-web/tools/build-armors.mjs` generates all of it from the bodies and clothes of the set. The client loads a piece when somebody wears it, and binds it to the bones of any human figure by bone name. `client-web/src/armor-models.js` says which armour id uses which piece or which of the four `armor` options. An `armor` part given in the `appearance` of the mission data wins over the worn armour.

- The folder has its own budget of 3 MiB. A dressed figure stays within the limits of a character: 14,000 visible triangles, 8 materials.
- `strip` in the manifest lists what a piece covers: the figure's triangles of the named `materials` that belong to the named `bones` are left out, so the body cannot poke through. Bones that are not listed stay visible.
- `cloakRoom` is the distance, in the units of the GLB, by which a cloak is moved away from the body when a piece is worn.
- Metal is the material `plate`, with vertex colours and no texture. The materials `cloth_a`, `cloth_b`, `leather` and `metal` take the colours and the textures of the wearer.
- The skeletons and the `aquir` do not wear pieces.
- `client-web/test/armor-pieces.test.mjs` fails when a shipped file differs from what the script makes, or when a dressed figure is over the budget.

## Weapons and shields by code

`node client-web/tools/build-weapons.mjs` generates the weapons that have no KayKit or Quaternius model, and the three shields, into `client-web/assets/3d/models/weapons/` and `client-web/assets/3d/models/shields/`. `client-web/src/weapon-models.js` maps every weapon and shield id to a model, and lists the weapons that share one, with the reason. They have vertex colours and no texture.

- A weapon follows the rule of the other models: blade or shaft along +Y, grip at the origin.
- A shield has its handle at the origin, its face towards +Z and its top towards +Y. The client puts it on `handslot.l`, turned so that its top stays within 24° of upright (of the chest when the wearer lies), and only when the left hand is free and the weapon needs one hand.

## Style

M.A.G.U.S. is dark fantasy: worn, muted materials, believable late medieval clothing, human proportions (about 7 to 7.5 heads tall). The camera is orthographic and isometric and a figure is about 90 to 160 pixels tall, so silhouette, value contrast between body parts and a clear pose matter more than small detail.

## Drawn bow

The `bow` model may bend: its meshes have a morph target named `draw` (0 = at rest, 1 = full draw: limbs bent, string at the right hand), and a node named `nocked_arrow` that holds an arrow lying on the string and has the same morph target. The clip entries `Ranged_Bow_Draw`, `Ranged_Bow_Aiming_Idle` and `Ranged_Bow_Release` then have `"draw": [[t, value], ...]`, sorted by `t` (0..1), read linearly and measured so that the string follows the right hand. The client sets the morph target from it; `nocked_arrow` is visible while the value is above 0.05. In `Ranged_Bow_Release` the value falls to 0 at `release` within 0.03.
