import React, { useState, useEffect, useMemo } from 'react';
import {
  Polygon,
  CircleMarker,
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
  basisText,
  positionColour,
  valueText as valueTextOf,
  variableLegend,
} from '../../utils/colourMap';
import { getSeasonalAt, getSeasonalDays } from '../../data';
import { SEASONS } from '../../utils/seasons';
import { flyToClearOfPanels } from './siteOpeningView';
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
        // Over every season, so that a colour stands for the same value whichever season shows.
        .flatMap(s => SEASONS.map(({ key }) => getSeasonalAt(s.id, VARIABLE_FOR_LAYER[dataOption], depth, key)));
    }
    return variableLegend(dataOption, { values, redoxMin, redoxMax });
  }, [areas, activeAreaId, dataOption, depth, redoxMin, redoxMax]);

  const getColor = v => (legend && positionColour(legend, v)) || defaultColour;

  return (
    <>
      <MapCard
        legend={legend}
      />

      {areas.map(area => {
        if (!area.geom?.coordinates) return null;
        const positions = area.geom.coordinates.map(
          ring => ring.map(([lng, lat]) => [lat, lng])
        );
        const isActive = area.id === activeAreaId;

        return (
          <React.Fragment key={area.id}>
            <Polygon
              positions={positions}
              pathOptions={areaPathOptions(areaColour(isActive, defaultColour))}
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

            {isActive && hasZoomed && PROFILE_TYPE_FOR_DATA[dataOption] &&
              area.sensors
                .filter(s => s.profile_type === PROFILE_TYPE_FOR_DATA[dataOption])
                .map(sensor => {
                  const c = sensor.geom['4326'];
                  if (!c) return null;
                  const { x: lon, y: lat } = c;

                  const value = getSeasonalAt(sensor.id, VARIABLE_FOR_LAYER[dataOption], depth, season);
                  const clr = getColor(value);
                  const valueText = valueTextOf(dataOption, value, depth);
                  const basis = basisText(dataOption, getSeasonalDays(sensor.id, VARIABLE_FOR_LAYER[dataOption], depth, season));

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
                        {basis && (
                          <>
                            <br />
                            {basis}
                          </>
                        )}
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
