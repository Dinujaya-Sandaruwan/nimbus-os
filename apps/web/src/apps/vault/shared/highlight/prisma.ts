import { StreamLanguage, type StringStream } from '@codemirror/language';

const KEYWORDS = /^(?:model|enum|datasource|generator|type|view)\b/;
const SCALARS = /^(?:String|Boolean|Int|BigInt|Float|Decimal|DateTime|Json|Bytes|Unsupported)\b/;
const CONSTANTS = /^(?:true|false|null)\b/;

/** Prisma has no parser in the language list; its schemas only need a few token kinds. */
function token(stream: StringStream): string | null {
  if (stream.eatSpace()) return null;
  if (stream.match('//')) {
    stream.skipToEnd();
    return 'comment';
  }
  if (stream.match(/^"(?:[^"\\]|\\.)*"?/)) return 'string';
  if (stream.match(/^@@?[\w.]+/)) return 'meta';
  if (stream.match(/^-?\d+(?:\.\d+)?/)) return 'number';
  if (stream.match(KEYWORDS)) return 'keyword';
  if (stream.match(SCALARS)) return 'typeName';
  if (stream.match(CONSTANTS)) return 'atom';
  if (stream.match(/^\w+(?=\()/)) return 'function';
  if (stream.match(/^[A-Z]\w*/)) return 'typeName';
  if (stream.match(/^\w+/)) return 'variableName';
  stream.next();
  return null;
}

export const prismaLanguage = StreamLanguage.define({ name: 'prisma', token });
