/** The shapes on offer, in the order PowerPoint's gallery has them. */
export interface ShapeChoice {
  prst: string;
  name: string;
  head?: boolean;
  tail?: boolean;
}

export const SHAPE_SECTIONS: { title: string; shapes: ShapeChoice[] }[] = [
  {
    title: 'Lines',
    shapes: [
      { prst: 'line', name: 'Line' },
      { prst: 'straightConnector1', name: 'Arrow', tail: true },
      { prst: 'straightConnector1', name: 'Double Arrow', head: true, tail: true },
      { prst: 'bentConnector3', name: 'Elbow Connector' },
      { prst: 'bentConnector3', name: 'Elbow Arrow', tail: true },
      { prst: 'curvedConnector3', name: 'Curved Connector' },
      { prst: 'curvedConnector3', name: 'Curved Arrow', tail: true },
    ],
  },
  {
    title: 'Rectangles',
    shapes: [
      { prst: 'rect', name: 'Rectangle' },
      { prst: 'roundRect', name: 'Rounded Rectangle' },
      { prst: 'snip1Rect', name: 'Snipped Rectangle' },
      { prst: 'round1Rect', name: 'One Round Corner' },
      { prst: 'round2SameRect', name: 'Two Round Corners' },
    ],
  },
  {
    title: 'Basic Shapes',
    shapes: [
      { prst: 'ellipse', name: 'Oval' },
      { prst: 'triangle', name: 'Triangle' },
      { prst: 'rtTriangle', name: 'Right Triangle' },
      { prst: 'parallelogram', name: 'Parallelogram' },
      { prst: 'trapezoid', name: 'Trapezoid' },
      { prst: 'diamond', name: 'Diamond' },
      { prst: 'pentagon', name: 'Pentagon' },
      { prst: 'hexagon', name: 'Hexagon' },
      { prst: 'heptagon', name: 'Heptagon' },
      { prst: 'octagon', name: 'Octagon' },
      { prst: 'decagon', name: 'Decagon' },
      { prst: 'donut', name: 'Donut' },
      { prst: 'frame', name: 'Frame' },
      { prst: 'can', name: 'Can' },
      { prst: 'cube', name: 'Cube' },
      { prst: 'heart', name: 'Heart' },
      { prst: 'lightningBolt', name: 'Lightning Bolt' },
      { prst: 'sun', name: 'Sun' },
      { prst: 'moon', name: 'Moon' },
      { prst: 'cloud', name: 'Cloud' },
      { prst: 'plus', name: 'Cross' },
      { prst: 'bracketPair', name: 'Brackets' },
    ],
  },
  {
    title: 'Block Arrows',
    shapes: [
      { prst: 'rightArrow', name: 'Right Arrow' },
      { prst: 'leftArrow', name: 'Left Arrow' },
      { prst: 'upArrow', name: 'Up Arrow' },
      { prst: 'downArrow', name: 'Down Arrow' },
      { prst: 'leftRightArrow', name: 'Left-Right Arrow' },
      { prst: 'upDownArrow', name: 'Up-Down Arrow' },
      { prst: 'homePlate', name: 'Pentagon Arrow' },
      { prst: 'chevron', name: 'Chevron' },
    ],
  },
  {
    title: 'Flowchart',
    shapes: [
      { prst: 'flowChartProcess', name: 'Process' },
      { prst: 'flowChartAlternateProcess', name: 'Alternate Process' },
      { prst: 'flowChartDecision', name: 'Decision' },
      { prst: 'flowChartInputOutput', name: 'Data' },
      { prst: 'flowChartPredefinedProcess', name: 'Predefined Process' },
      { prst: 'flowChartDocument', name: 'Document' },
      { prst: 'flowChartTerminator', name: 'Terminator' },
      { prst: 'flowChartConnector', name: 'Connector' },
      { prst: 'flowChartExtract', name: 'Extract' },
    ],
  },
  {
    title: 'Stars',
    shapes: [
      { prst: 'star4', name: '4-Point Star' },
      { prst: 'star5', name: '5-Point Star' },
      { prst: 'star6', name: '6-Point Star' },
      { prst: 'star8', name: '8-Point Star' },
    ],
  },
  {
    title: 'Callouts',
    shapes: [
      { prst: 'wedgeRectCallout', name: 'Rectangular Callout' },
      { prst: 'wedgeRoundRectCallout', name: 'Rounded Callout' },
      { prst: 'wedgeEllipseCallout', name: 'Oval Callout' },
    ],
  },
];
