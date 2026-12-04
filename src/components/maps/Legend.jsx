import { useState } from 'react';
import { legendLabel } from '../../utils/colourMap';
import { usePhone } from '../../utils/phone';

const STEPS = 10;

/**
 * A colour scale with its title and its minimum, middle and maximum, which folds away behind a
 * toggle. On a phone the scale runs across, low to high from the left, and folded it keeps its title.
 */
export default function Legend({ title, colorScale, minVal, maxVal }) {
  const [isVisible, setIsVisible] = useState(true);
  const phone = usePhone();
  const label = value => legendLabel(value, minVal, maxVal);
  const labels = [label(maxVal), label((minVal + maxVal) / 2), label(minVal)];
  const stops = colorScale.colors(STEPS).reverse().join(', ');

  return (
    <div className={`legend-container${isVisible ? '' : ' legend-collapsed'}`}>
      <button
        type="button"
        className="toggle-button"
        aria-label={isVisible ? 'Hide legend' : 'Show legend'}
        onClick={() => setIsVisible(!isVisible)}
      >
        {isVisible ? '▾' : '▴'}
      </button>
      {!isVisible && phone && <div className="legend-collapsed-name">{title}</div>}
      {isVisible && (
        <div className="legend-content">
          <div className="legend-title">{title}</div>
          <div className="legend-color-bar-container">
            <div className="legend-color-bar" style={{ background: `linear-gradient(${phone ? 'to left' : 'to bottom'}, ${stops})` }} />
            <div className="legend-labels">
              {labels.map((value, index) => (
                <div key={index} className="legend-label">{value}</div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
