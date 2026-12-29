import { memo, useMemo } from 'react';
import { GeoJSONSource, Layer, useRoadLabelAnchor } from '@maplibre/maplibre-react-native';
import { campusGrounds } from 'apppath-campus-drawing';
import { groundLook, STALL_ZOOM, stallColours } from 'apppath-campus-look';
import { groundTones } from 'apppath-campus-tones';

type Ground = { beforeId: string; data: string };

export function useCampusGround(enabled: boolean) {
  const beforeId = useRoadLabelAnchor();
  // Native PGMaps ships the drawings with the app. Only parse them on
  // first use with a matching street style. Satellite imagery stays clear.
  return useMemo(() => enabled && beforeId ? { beforeId, data: campusGrounds() } : undefined,
    [enabled, beforeId]);
}

// PGMaps Field CampusLayers.tsx at 125fe8ab, in the pinned app's simple
// light/dark theme. The MapLibre host disposes these with the GeoJSON source.
export const CampusGround = memo(function CampusGround({
  ground,
  dark,
  palette,
}: {
  ground?: Ground;
  dark: boolean;
  palette: { building: string; buildingOutline: string };
}) {
  if (!ground) return null;
  const theme = dark ? 'dark' : 'light';
  const { beforeId, data } = ground;
  return (
    <GeoJSONSource id="campus-grounds" data={data} tolerance={0}>
      {groundLook(groundTones.simple[theme], 'campus-grounds', 13.5).map((layer) => (
        <Layer key={layer.id} {...layer} beforeId={beforeId} />
      ))}
      <Layer
        id="campus-stalls"
        beforeId={beforeId}
        type="line"
        minzoom={STALL_ZOOM}
        filter={['==', ['get', 'kind'], 'stall']}
        paint={{ 'line-color': stallColours[theme], 'line-width': 1 }}
      />
      <Layer
        id="campus-other-buildings"
        beforeId="campus-buildings"
        type="fill"
        filter={['==', ['get', 'kind'], 'building']}
        paint={{ 'fill-color': palette.building, 'fill-outline-color': palette.buildingOutline }}
      />
    </GeoJSONSource>
  );
});
