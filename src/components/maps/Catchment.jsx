import React, { useState, useEffect, useMemo } from 'react';
import {
  Polygon,
  CircleMarker,
  ImageOverlay,
  Tooltip,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import MapCard from './MapCard';
import 'leaflet/dist/leaflet.css';
import {
  PROFILE_TYPE_FOR_DATA,
  VARIABLE_FOR_LAYER,
  positionColour,
  fieldText,
  valueText as valueTextOf,
  variableLegend,
} from '../../utils/colourMap';
import { getSeasonalAt, isInterpolated } from '../../data';
import { flyToClearOfPanels } from './siteOpeningView';
import { fieldImage } from './fieldImage';
import FieldHover, { TapReading } from './FieldHover';
import { MARKER_RADIUS, MARKER_TOOLTIP_OFFSET, areaColour, areaPathOptions, markerPathOptions } from './mapStyle';

export function CatchmentLayers({
  areas,
  activeAreaId,
  dataOption,
  onAreaClick,
  recenterSignal,
  onRecenterHandled,
  centroid,
  defaultColour,
  depth,
  season,
  redoxMin,
  redoxMax,
  areaWash = true,
}) {
  const map = useMap();
  const [hasZoomed, setHasZoomed] = useState(false);

  const allAreaBounds = (areaList) => {
    const coords = areaList
      .filter(a => a.geom?.coordinates)
      .flatMap(a => a.geom.coordinates.flatMap(ring => ring.map(([lng, lat]) => [lat, lng])));
    return coords.length ? L.latLngBounds(coords).pad(0.15) : null;
  };

  useEffect(() => {
    if (!areas.length || !recenterSignal) return;
    setHasZoomed(false);

    const doFly = () => {
      // Registered before the fly: Leaflet emits moveend synchronously when it does not animate.
      map.once('moveend', () => {
        setHasZoomed(true);
        onRecenterHandled();
      });
      if (activeAreaId) {
        const coords = areas
          .find(a => a.id === activeAreaId)
          ?.geom.coordinates.flatMap(ring => ring.map(([lng, lat]) => [lat, lng]));
        flyToClearOfPanels(map, L.latLngBounds(coords));
      } else {
        const b = allAreaBounds(areas);
        if (b) {
          flyToClearOfPanels(map, b);
        } else {
          map.flyTo(centroid, 13, { duration: 1 });
        }
      }
    };

    map._loaded ? doFly() : map.once('load', doFly);
  }, [areas, activeAreaId, recenterSignal, map, centroid, onRecenterHandled]);

  const legend = useMemo(() => {
    let values = [];
    if (dataOption && dataOption !== 'Redox') {
      values = (activeAreaId
        ? areas.find(a => a.id === activeAreaId)?.sensors || []
        : areas.flatMap(a => a.sensors)
      )
        .filter(s => s.profile_type === PROFILE_TYPE_FOR_DATA[dataOption])
        // The shown season's alone: each map spans its own values, as the project's maps do.
        .map(s => getSeasonalAt(s.id, VARIABLE_FOR_LAYER[dataOption], depth, season));
    }
    return variableLegend(dataOption, { values, redoxMin, redoxMax });
  }, [areas, activeAreaId, dataOption, depth, season, redoxMin, redoxMax]);


  // The field's value under the pointer, named as the 3D view names a slice's.
  const fieldLabel = useMemo(
    () => value => fieldText(dataOption, value, depth),
    [dataOption, depth],
  );
  // The [lat, lng] of the active area's points, drawn over its field, which keep their own tooltips.
  const shownPoints = useMemo(
    () =>
      (areas.find(a => a.id === activeAreaId)?.sensors ?? [])
        .filter(s => s.profile_type === PROFILE_TYPE_FOR_DATA[dataOption] && s.geom['4326'])
        .map(s => [s.geom['4326'].y, s.geom['4326'].x]),
    [areas, activeAreaId, dataOption],
  );

  return (
    <>
      <MapCard
        legend={legend}
      />
      {!areas.some(a => a.id === activeAreaId && a.geom?.coordinates) && <TapReading />}

      {areas.map(area => {
        if (!area.geom?.coordinates) return null;
        const positions = area.geom.coordinates.map(
          ring => ring.map(([lng, lat]) => [lat, lng])
        );
        const isActive = area.id === activeAreaId;
        // An interpolated layer's field over the season, under its points, by the project's method.
        const field = isActive && hasZoomed && PROFILE_TYPE_FOR_DATA[dataOption] && isInterpolated(VARIABLE_FOR_LAYER[dataOption])
          ? fieldImage(area, dataOption, depth, season, legend)
          : null;

        return (
          <React.Fragment key={area.id}>
            <Polygon
              positions={positions}
              // Unfilled under a field, so the field shows in its own colours.
              pathOptions={{ ...areaPathOptions(areaColour(isActive, defaultColour)), ...(field || !areaWash ? { fillOpacity: 0 } : {}) }}
              eventHandlers={{
                add: e => e.target.bringToBack(),
                click: () => !isActive && onAreaClick(area.id, true),
              }}
            >
              {!isActive && (
                <Tooltip permanent interactive
                  eventHandlers={{ click: () => onAreaClick(area.id, true) }}
                >
                  {area.name}
                </Tooltip>
              )}
            </Polygon>

            {field && <ImageOverlay key={field.url} url={field.url} bounds={field.bounds} pane="fieldPane" />}
            {/* On the phone layout a tap reads the points, the tower and the field. */}
            {isActive && <TapReading valueAt={field?.valueAt ?? null} label={fieldLabel} />}
            {field && (
              <FieldHover
                valueAt={field.valueAt}
                label={fieldLabel}
                points={shownPoints}
              />
            )}

            {isActive && hasZoomed && PROFILE_TYPE_FOR_DATA[dataOption] &&
              area.sensors
                .filter(s => s.profile_type === PROFILE_TYPE_FOR_DATA[dataOption])
                .map(sensor => {
                  const c = sensor.geom['4326'];
                  if (!c) return null;
                  const { x: lon, y: lat } = c;

                  const value = getSeasonalAt(sensor.id, VARIABLE_FOR_LAYER[dataOption], depth, season);
                  // No marker where the season and depth shown hold no value, as the project's maps draw none.
                  if (value == null) return null;
                  const clr = (legend && positionColour(legend, value)) || defaultColour;
                  const valueText = valueTextOf(dataOption, value, depth);

                  return (
                    <CircleMarker
                      key={sensor.id}
                      center={[lat, lon]}
                      pathOptions={markerPathOptions(clr)}
                      radius={MARKER_RADIUS}
                    >
                      {/* Its name and value on hover, as in the 3D view; nothing opens on a click. */}
                      <Tooltip direction="top" offset={[0, -MARKER_TOOLTIP_OFFSET]}>
                        <strong>{sensor.name}</strong>
                        <br />
                        {valueText}
                      </Tooltip>
                    </CircleMarker>
                  );
                })
            }
          </React.Fragment>
        );
      })}
    </>
  );
}
