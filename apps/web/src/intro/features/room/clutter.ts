import { Group } from 'three';

import { buildBackpack } from './backpack';
import { buildBin } from './bin';
import { buildPower } from './power';
import { buildMovingBoxes } from './cardboard';

export function buildClutter(): Group {
  const group = new Group();
  group.name = 'clutter';
  group.add(buildMovingBoxes(), buildBin(), buildPower(), buildBackpack());
  return group;
}
