import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { OFFICE_THEME } from '@/components/office/theme';

import { CfFormatDialog } from './CfFormatDialog';
import { fromOfficeColor, toOfficeColor } from './officeColor';

beforeAll(() => {
  Element.prototype.scrollIntoView = () => undefined;
});
afterEach(cleanup);

describe('CfFormatDialog', () => {
  it('sets font style, strikethrough and borders, and Clear unsets the open tab', () => {
    const onOk = vi.fn();
    render(
      <CfFormatDialog
        format={{ fontColor: '#9C0006' }}
        theme={OFFICE_THEME}
        onOk={onOk}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('option', { name: 'Bold Italic' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Strikethrough' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Border' }));
    fireEvent.click(screen.getByRole('button', { name: 'Outline' }));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onOk).toHaveBeenLastCalledWith(
      expect.objectContaining({
        bold: true,
        italic: true,
        strike: true,
        fontColor: '#9C0006',
        borderTop: { style: 'thin', color: '#000000' },
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onOk).toHaveBeenLastCalledWith({
      bold: true,
      italic: true,
      strike: true,
      fontColor: '#9C0006',
    });
  });

  it('shows No Format Set until something is set', () => {
    render(
      <CfFormatDialog format={undefined} theme={OFFICE_THEME} onOk={vi.fn()} onCancel={vi.fn()} />,
    );
    expect(screen.getByRole('img', { name: 'Preview' }).textContent).toBe('No Format Set');
  });

  it('converts colours between the pickers and the model', () => {
    expect(fromOfficeColor('accent1+40')).toEqual({ theme: 4, tint: 0.4 });
    expect(fromOfficeColor('#ffc7ce')).toBe('#FFC7CE');
    expect(fromOfficeColor('auto')).toBeUndefined();
    expect(toOfficeColor({ theme: 1, tint: -0.25 })).toBe('text1-25');
  });
});
