import { describe, expect, it, vi } from 'vitest';

import {
  guestAddress,
  guestCommand,
  guestPath,
  isGuestAddress,
  nothingRunning,
  parseGuestResponse,
} from './guest-web';

vi.mock('@/system/vm/machine', () => ({ machine: {} }));
vi.mock('@/system/fs', () => ({ fs: {} }));

const answer = (text: string) => new TextEncoder().encode(text);
const bodyOf = (buffer: ArrayBuffer) => new TextDecoder().decode(buffer);

describe('addresses', () => {
  it('treats the local host as the machine, and nothing else', () => {
    expect(isGuestAddress('http://localhost:3000/')).toBe(true);
    expect(isGuestAddress('http://127.0.0.1/')).toBe(true);
    expect(isGuestAddress('https://example.com/')).toBe(false);
    expect(isGuestAddress('http://localhost.example.com/')).toBe(false);
    expect(isGuestAddress('nimbus:start')).toBe(false);
  });

  it('turns an address into a frame path and back', () => {
    const address = 'http://localhost:3000/a/b?c=1#d';
    expect(guestPath(address)).toBe('/__guest/3000/a/b?c=1#d');
    expect(guestAddress(guestPath(address))).toBe(address);
    expect(guestPath('http://localhost/')).toBe('/__guest/80/');
    expect(guestAddress('/__guest/80/')).toBe('http://localhost/');
    expect(guestAddress('/__guest/3000')).toBe('http://localhost:3000/');
    expect(guestAddress('/index.html')).toBeNull();
  });
});

describe('guestCommand', () => {
  const request = {
    port: 3000,
    path: '/',
    method: 'GET',
    headers: [],
    answerFile: '/var/tmp/answer',
  };

  it('asks for a page and keeps its cookies per port', () => {
    const command = guestCommand(request);
    expect(command).toContain("'http://localhost:3000/'");
    expect(command).toContain('-c /tmp/.nimbus-web-3000');
    expect(command).toContain("-o '/var/tmp/answer'");
  });

  it('quotes what comes from the page, so it can never become a command', () => {
    const command = guestCommand({
      ...request,
      path: "/a'; rm -rf /; '",
      headers: [['x-note', "it's $(reboot)"]],
    });
    expect(command).toContain(`'http://localhost:3000/a'\\''; rm -rf /; '\\'''`);
    expect(command).toContain(`'x-note: it'\\''s $(reboot)'`);
  });

  it('drops what curl has to set itself, and sends a body from a file', () => {
    const command = guestCommand({
      ...request,
      method: 'POST',
      headers: [
        ['host', 'desktop'],
        ['sec-fetch-mode', 'cors'],
        ['content-type', 'text/plain'],
      ],
      bodyFile: '/var/tmp/body',
    });
    expect(command).not.toContain('desktop');
    expect(command).not.toContain('sec-fetch');
    expect(command).toContain("'content-type: text/plain'");
    expect(command).toContain("--data-binary '@/var/tmp/body'");
  });

  it('uses a real HEAD, which would otherwise wait for a body', () => {
    expect(guestCommand({ ...request, method: 'HEAD' })).toContain(' -I ');
  });
});

describe('parseGuestResponse', () => {
  it('splits the answer and drops headers that would stop the page showing', () => {
    const parsed = parseGuestResponse(
      answer(
        'HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nX-Frame-Options: DENY\r\nSet-Cookie: a=1\r\nContent-Length: 2\r\n\r\nhi',
      ),
      3000,
    );
    expect(parsed?.status).toBe(200);
    expect(parsed?.headers).toEqual([['Content-Type', 'text/html']]);
    expect(bodyOf(parsed?.body ?? new ArrayBuffer(0))).toBe('hi');
  });

  it('skips interim answers', () => {
    const parsed = parseGuestResponse(
      answer('HTTP/1.1 100 Continue\r\n\r\nHTTP/1.1 201 Created\r\nA: b\r\n\r\nok'),
      3000,
    );
    expect(parsed?.status).toBe(201);
    expect(bodyOf(parsed?.body ?? new ArrayBuffer(0))).toBe('ok');
  });

  it('keeps redirects on the frame path, and outside sites outside', () => {
    const location = (value: string) =>
      parseGuestResponse(answer(`HTTP/1.1 302 Found\r\nLocation: ${value}\r\n\r\n`), 8000)
        ?.headers[0]?.[1];
    expect(location('/login')).toBe('/__guest/8000/login');
    expect(location('http://localhost:8000/x')).toBe('/__guest/8000/x');
    expect(location('https://example.com/')).toBe('https://example.com/');
  });

  it('finds no answer in empty output', () => {
    expect(parseGuestResponse(new Uint8Array(0), 3000)).toBeNull();
    expect(parseGuestResponse(answer('curl: refused\r\n\r\n'), 3000)).toBeNull();
  });
});

describe('nothingRunning', () => {
  it('names the port and says what to do', () => {
    const page = nothingRunning(5000);
    expect(page.status).toBe(502);
    expect(bodyOf(page.body)).toContain('localhost:5000');
  });
});
