import { anchorPoint, EMU_PER_PX } from '../../shared/model/anchor';
import { nextPictureId, type SheetPicture } from '../../shared/model/pictures';
import {
  NS_R,
  anchorObject,
  anchorXml,
  readAnchorPosition,
  type DrawingContributor,
} from '../../shared/ooxml/drawing';
import { attr, el, findAll, kid, relAttr } from '../../shared/ooxml/xml';

/**
 * Pictures in a sheet's drawing: each a `pic` anchored over the grid,
 * pointing at its own image part (`xl/media/imageN.png`).
 */

export const REL_IMAGE =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image';

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpeg',
  'image/gif': 'gif',
  'image/bmp': 'bmp',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'image/tiff': 'tiff',
  'image/x-emf': 'emf',
  'image/x-wmf': 'wmf',
};

const MIME_OF: Record<string, string> = {
  ...Object.fromEntries(Object.entries(EXTENSIONS).map(([mime, ext]) => [ext, mime])),
  jpg: 'image/jpeg',
  tif: 'image/tiff',
};

export const picturesDrawing: DrawingContributor = {
  name: 'pictures',
  writeAnchors: (ctx) =>
    (ctx.sheet.pictures ?? []).map((picture) => {
      const path = ctx.pkg.freePath('xl/media/image', `.${EXTENSIONS[picture.mime] ?? 'png'}`);
      ctx.pkg.addPart(path, picture.mime, picture.data);
      const rid = ctx.addDrawingRel(REL_IMAGE, path);
      const from = anchorPoint(ctx.sheet, picture.anchor.from);
      const to = anchorPoint(ctx.sheet, picture.anchor.to);
      const pic = el(
        'xdr:pic',
        {},
        el(
          'xdr:nvPicPr',
          {},
          el('xdr:cNvPr', { id: picture.id + 1, name: picture.name, descr: picture.description }),
          el('xdr:cNvPicPr', {}, el('a:picLocks', { noChangeAspect: 1 })),
        ),
        el(
          'xdr:blipFill',
          {},
          el('a:blip', { 'xmlns:r': NS_R, 'r:embed': rid }),
          el('a:stretch', {}, el('a:fillRect')),
        ),
        el(
          'xdr:spPr',
          {},
          el(
            'a:xfrm',
            {},
            el('a:off', {
              x: Math.round(from.x * EMU_PER_PX),
              y: Math.round(from.y * EMU_PER_PX),
            }),
            el('a:ext', {
              cx: Math.round((to.x - from.x) * EMU_PER_PX),
              cy: Math.round((to.y - from.y) * EMU_PER_PX),
            }),
          ),
          el('a:prstGeom', { prst: 'rect' }, el('a:avLst')),
        ),
      );
      return { id: picture.id, markup: anchorXml(picture.anchor, pic) };
    }),
  readAnchor: (anchor, ctx) => {
    const pic = kid(anchor, 'pic');
    if (!pic) return false;
    const blip = findAll(pic, 'blip')[0];
    const rel = ctx.drawingRels.get(relAttr(blip, 'embed') ?? '');
    const data = rel && !rel.external ? ctx.pkg.bytes(rel.target) : undefined;
    const extension = rel?.target.split('.').pop()?.toLowerCase() ?? '';
    const mime = MIME_OF[extension];
    if (!data || !mime) return true;
    const pictures = ctx.sheet.pictures ?? [];
    const id = nextPictureId(pictures);
    const object = anchorObject(anchor);
    const props = findAll(pic, 'cNvPr')[0];
    const picture: SheetPicture = {
      id,
      name: object.name ?? `Picture ${String(pictures.length + 1)}`,
      anchor: readAnchorPosition(anchor, ctx),
      mime,
      data,
    };
    const description = attr(props, 'descr');
    if (description) picture.description = description;
    ctx.sheet.pictures = [...pictures, picture];
    return true;
  },
};
