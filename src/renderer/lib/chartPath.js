export const linePath = (points) => points.map(([x, y], index) => `${index ? 'L' : 'M'}${x},${y}`).join(' ');

export const areaPath = (points, baseline) =>
    points.length ? `${linePath(points)} L${points.at(-1)[0]},${baseline} L${points[0][0]},${baseline} Z` : '';
