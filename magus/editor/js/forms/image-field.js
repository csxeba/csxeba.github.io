import { createImageCropWidget } from '../image-crop-widget.js';
import { imageTarget } from '../image-crop-model.js';

export function imageNames(ctx, kind) {
  const scope = ctx?.store?.state?.scope ?? '';
  const docs = ctx?.store?.docs?.() ?? {};
  const parts = scope.split('/');
  const campaign = parts[0] === 'campaigns' ? parts[1] : null;
  const campaignDoc = campaign ? docs[`campaigns/${campaign}/campaign.json`] : null;
  const missionId = parts.length > 2 ? parts[2] : null;
  const missionDoc = missionId ? docs[`${scope}/mission.json`] : null;
  const places = (campaignDoc?.locations ?? [])
    .map((location) => location?.name)
    .filter((name) => typeof name === 'string' && name.trim() !== '');
  return {
    title: missionDoc?.title ?? campaignDoc?.title ?? '',
    description: missionDoc?.teaser ?? missionDoc?.subtitle ?? campaignDoc?.description ?? '',
    places
  };
}

export function defaultFileBase(ctx, kind) {
  const scope = ctx?.store?.state?.scope ?? '';
  const parts = scope.split('/');
  if (kind === 'map') return 'map';
  if (parts[0] === 'campaigns' && parts.length > 2) return `${parts[2]}-cover`;
  return imageTarget(kind).fileBase;
}

export function imageFieldControl(spec, value, { onChange, ctx, id }) {
  const kind = spec.imageKind ?? 'cover';
  const root = createImageCropWidget({
    kind,
    value: typeof value === 'string' ? value : '',
    ctx,
    id,
    fileBase: spec.fileBase ?? defaultFileBase(ctx, kind),
    names: imageNames(ctx, kind),
    onChange: (next) => onChange(next === '' ? undefined : next)
  });
  return root;
}
