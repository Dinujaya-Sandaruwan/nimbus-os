/** Why a book can't be opened, worded for the reader rather than for a log. */
export type BookErrorCode = 'damaged' | 'drm' | 'password' | 'empty' | 'missing' | 'too-large';

export class BookError extends Error {
  readonly code: BookErrorCode;
  constructor(code: BookErrorCode, message: string) {
    super(message);
    this.name = 'BookError';
    this.code = code;
  }
}

const TITLES: Record<BookErrorCode, string> = {
  damaged: 'This book is damaged',
  drm: 'This book is locked with DRM',
  password: 'This document needs a password',
  empty: 'This book has nothing to read',
  missing: 'This book is no longer there',
  'too-large': 'This book is too large',
};

/** A headline and an explanation for any failure, known or not. */
export function describeBookError(error: unknown): { title: string; message: string } {
  if (error instanceof BookError) return { title: TITLES[error.code], message: error.message };
  const message = error instanceof Error ? error.message : String(error);
  return { title: 'This book could not be opened', message };
}
