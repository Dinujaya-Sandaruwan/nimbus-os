import { Schema } from 'prosemirror-model';

import { marks } from './marks';
import { nodes } from './nodes';

export const schema = new Schema({ nodes, marks });

export { cssColorToHex, cssSizeToPt } from './marks';
export { DOC_ATTRS, plainText, type DocAttrName, type FieldType, type ImageWrap } from './nodes';
