import type { TabDef } from '@/components/office/OfficeRibbon';
import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';

import { ClipboardGroup } from '../../features/clipboard/ClipboardGroup';
import { NAVIGATION_PANE } from '../../features/find/commands';
import { EditingGroup } from '../../features/find/EditingGroup';
import { DesignTab } from '../../features/design/DesignTab';
import { DropCapButton } from '../../features/dropcap/DropCapButton';
import { EquationButton } from '../../features/equation/EquationButton';
import { EquationTab } from '../../features/equation/EquationTab';
import { PictureFormatTab } from '../../features/pictures/PictureFormatTab';
import { FontGroup } from '../../features/font/FontGroup';
import { WordArtStylesGroup } from '../../features/font/WordArtStylesGroup';
import { FormatPainterButton } from '../../features/formatPainter/FormatPainterButton';
import { CommentsGroup } from '../../features/comments/CommentsGroup';
import { CaptionGroup } from '../../features/fields/CaptionGroup';
import { DateTimeButton } from '../../features/fields/DateTimeButton';
import { QuickPartsButton } from '../../features/fields/QuickPartsButton';
import { LayoutTab } from '../../features/layout/LayoutTab';
import { LinksGroup } from '../../features/links/LinksGroup';
import { ListButtons } from '../../features/lists/ListButtons';
import { HelpTab } from '../../features/help/HelpTab';
import { HeaderFooterGroup } from '../../features/headers/HeaderFooterGroup';
import { HeaderFooterTab } from '../../features/headers/HeaderFooterTab';
import { BreaksButton } from '../../features/pages/BreaksButton';
import { PagesGroup } from '../../features/pages/PagesGroup';
import { PicturesGroup } from '../../features/pictures/PicturesGroup';
import { ProofingGroup } from '../../features/proofing/ProofingGroup';
import { PageBordersButton } from '../../features/paragraph/PageBordersButton';
import { ParagraphLayoutGroup } from '../../features/paragraph/ParagraphLayoutGroup';
import { ParagraphGroup } from '../../features/paragraph/ParagraphGroup';
import { SelectMenu } from '../../features/select/SelectMenu';
import { SortButton } from '../../features/sort/SortButton';
import { SymbolsGroup } from '../../features/symbols/SymbolsGroup';
import { applyStyle } from '../../features/styles/apply';
import { StylesGroup } from '../../features/styles/StylesGroup';
import { TableDesignTab } from '../../features/tables/TableDesignTab';
import { TableLayoutTab } from '../../features/tables/TableLayoutTab';
import { TablesGroup } from '../../features/tables/TablesGroup';
import { ShapeFormatTab } from '../../features/textbox/ShapeFormatTab';
import { TextBoxButton } from '../../features/textbox/TextBoxButton';
import { WordArtButton } from '../../features/textbox/WordArtButton';
import { TocGroup } from '../../features/toc/TocGroup';
import { ChangesGroup } from '../../features/review/ChangesGroup';
import { ViewTab } from '../../features/view/ViewTab';
import { WatermarkButton } from '../../features/watermark/WatermarkButton';
import { FootnotesGroup } from '../../features/notes/FootnotesGroup';

/** Add Text's levels: Heading 1 to 3, or Normal to leave a paragraph out. */
const tocLevel = (level: number) => applyStyle(level ? `Heading${level}` : 'Normal');

/**
 * The ribbon's tabs in Word's order; each composes its features' groups.
 * Contextual tabs come last, while what they're for is open.
 */
export function ribbonTabs(
  headerOpen: boolean,
  boxOpen: boolean,
  equationOpen: boolean,
  tableOpen: boolean,
  pictureOpen: boolean,
): TabDef[] {
  return [
    {
      id: 'home',
      label: 'Home',
      keyTip: 'H',
      content: (
        <>
          <ClipboardGroup painter={<FormatPainterButton />} />
          <FontGroup />
          <ParagraphGroup lists={<ListButtons />} sort={<SortButton />} />
          <StylesGroup />
          <EditingGroup select={<SelectMenu />} />
        </>
      ),
    },
    {
      id: 'insert',
      label: 'Insert',
      keyTip: 'N',
      content: (
        <>
          <PagesGroup />
          <TablesGroup />
          <PicturesGroup />
          <LinksGroup />
          <CommentsGroup />
          <HeaderFooterGroup />
          <RibbonGroup label="Text">
            <TextBoxButton />
            <Rows>
              <Row>
                <QuickPartsButton />
              </Row>
              <Row>
                <WordArtButton />
              </Row>
              <Row>
                <DropCapButton />
              </Row>
            </Rows>
            <Rows>
              <Row>
                <DateTimeButton />
              </Row>
            </Rows>
          </RibbonGroup>
          <SymbolsGroup equation={<EquationButton />} />
        </>
      ),
    },
    {
      id: 'design',
      label: 'Design',
      keyTip: 'G',
      content: <DesignTab watermark={<WatermarkButton />} pageBorders={<PageBordersButton />} />,
    },
    {
      id: 'layout',
      label: 'Layout',
      keyTip: 'P',
      content: <LayoutTab breaks={<BreaksButton />} paragraph={<ParagraphLayoutGroup />} />,
    },
    {
      id: 'references',
      label: 'References',
      keyTip: 'S',
      content: (
        <>
          <TocGroup setLevel={tocLevel} />
          <FootnotesGroup />
          <CaptionGroup />
        </>
      ),
    },
    {
      id: 'review',
      label: 'Review',
      keyTip: 'R',
      content: (
        <>
          <ProofingGroup />
          <CommentsGroup />
          <ChangesGroup />
        </>
      ),
    },
    {
      id: 'view',
      label: 'View',
      keyTip: 'W',
      content: <ViewTab navigationPane={NAVIGATION_PANE} />,
    },
    { id: 'help', label: 'Help', keyTip: 'Y', content: <HelpTab /> },
    ...(headerOpen
      ? [
          {
            id: 'header-footer',
            label: 'Header & Footer',
            keyTip: 'JH',
            content: <HeaderFooterTab />,
            contextual: true,
          },
        ]
      : []),
    ...(boxOpen
      ? [
          {
            id: 'shape-format',
            label: 'Shape Format',
            keyTip: 'JD',
            content: <ShapeFormatTab wordArt={<WordArtStylesGroup />} />,
            contextual: true,
          },
        ]
      : []),
    ...(pictureOpen
      ? [
          {
            id: 'picture-format',
            label: 'Picture Format',
            keyTip: 'JP',
            content: <PictureFormatTab />,
            contextual: true,
          },
        ]
      : []),
    ...(equationOpen
      ? [
          {
            id: 'equation',
            label: 'Equation',
            keyTip: 'JE',
            content: <EquationTab />,
            contextual: true,
          },
        ]
      : []),
    ...(tableOpen
      ? [
          {
            id: 'table-design',
            label: 'Table Design',
            keyTip: 'JT',
            content: <TableDesignTab />,
            contextual: true,
          },
          {
            id: 'table-layout',
            label: 'Layout',
            keyTip: 'JL',
            content: <TableLayoutTab />,
            contextual: true,
          },
        ]
      : []),
  ];
}
