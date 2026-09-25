import { useEffect, useRef, useState } from 'react';

import { extension } from '@/system/fs/paths';

import styles from './Files.module.css';

interface RenameFieldProps {
  name: string;
  onCommit: (name: string) => void;
  onCancel: () => void;
  multiline?: boolean;
}

/** Inline name editor; selects the name without its extension, like other file managers. */
export function RenameField({ name, onCommit, onCancel, multiline = false }: RenameFieldProps) {
  const [value, setValue] = useState(name);
  const ref = useRef<HTMLTextAreaElement & HTMLInputElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.focus();
    const ext = extension(name);
    element.setSelectionRange(0, ext ? name.length - ext.length - 1 : name.length);
  }, [name]);

  const props = {
    ref,
    value,
    className: styles.rename,
    spellCheck: false,
    'aria-label': 'Name',
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setValue(event.target.value.replace(/\n/g, '')),
    onBlur: () => onCommit(value),
    onClick: (event: React.MouseEvent) => event.stopPropagation(),
    onDoubleClick: (event: React.MouseEvent) => event.stopPropagation(),
    onKeyDown: (event: React.KeyboardEvent) => {
      event.stopPropagation();
      if (event.key === 'Enter') {
        event.preventDefault();
        onCommit(value);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
      }
    },
  };
  return multiline ? <textarea rows={2} {...props} /> : <input {...props} />;
}
