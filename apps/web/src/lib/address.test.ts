import { describe, expect, it } from 'vitest';

import { displayAddress, hostOf, parseAddress, SEARCH_URL } from './address';

describe('parseAddress', () => {
  it('opens full web addresses as typed', () => {
    expect(parseAddress('https://example.org/a?b=1#c')).toEqual({
      kind: 'web',
      url: 'https://example.org/a?b=1#c',
    });
    expect(parseAddress('  HTTP://Example.org  ')).toEqual({
      kind: 'web',
      url: 'http://example.org/',
    });
  });

  it('adds https to bare domains', () => {
    expect(parseAddress('wikipedia.org')).toEqual({ kind: 'web', url: 'https://wikipedia.org/' });
    expect(parseAddress('en.wikipedia.org/wiki/Linux')).toEqual({
      kind: 'web',
      url: 'https://en.wikipedia.org/wiki/Linux',
    });
    expect(parseAddress('example.co.uk:8443/x')).toEqual({
      kind: 'web',
      url: 'https://example.co.uk:8443/x',
    });
  });

  it('uses http for localhost and IP addresses', () => {
    expect(parseAddress('localhost:8080')).toEqual({ kind: 'web', url: 'http://localhost:8080/' });
    expect(parseAddress('192.168.1.1/admin')).toEqual({
      kind: 'web',
      url: 'http://192.168.1.1/admin',
    });
  });

  it('searches for everything else', () => {
    expect(parseAddress('alpine linux')).toEqual({
      kind: 'search',
      url: `${SEARCH_URL}alpine%20linux`,
      query: 'alpine linux',
    });
    expect(parseAddress('nimbus')?.kind).toBe('search');
    expect(parseAddress('3.14')?.kind).toBe('search');
    expect(parseAddress('999.1.1.1')?.kind).toBe('search');
    expect(parseAddress('javascript:alert(1)')?.kind).toBe('search');
    expect(parseAddress('what is example.org?')?.kind).toBe('search');
  });

  it('opens files and the app’s own pages', () => {
    expect(parseAddress('file:///home/user/My%20Page.html')).toEqual({
      kind: 'file',
      path: '/home/user/My Page.html',
    });
    expect(parseAddress('/etc/motd')).toEqual({ kind: 'file', path: '/etc/motd' });
    expect(parseAddress('~/index.html', '/home/user')).toEqual({
      kind: 'file',
      path: '/home/user/index.html',
    });
    expect(parseAddress('pepol:start')).toEqual({ kind: 'internal', page: 'start' });
    expect(parseAddress('pepol://history/')).toEqual({ kind: 'internal', page: 'history' });
    expect(parseAddress('about:blank')).toEqual({ kind: 'internal', page: 'start' });
    expect(parseAddress('pepol:nope')?.kind).toBe('search');
  });

  it('still opens addresses from before the rename', () => {
    expect(parseAddress('nimbus:history')).toEqual({ kind: 'internal', page: 'history' });
  });

  it('ignores empty input', () => {
    expect(parseAddress('   ')).toBeNull();
  });
});

describe('displayAddress', () => {
  it('drops https and a bare trailing slash', () => {
    expect(displayAddress('https://example.org/')).toBe('example.org');
    expect(displayAddress('https://example.org/a/')).toBe('example.org/a/');
    expect(displayAddress('http://localhost:8080/')).toBe('http://localhost:8080/');
    expect(displayAddress('pepol:start')).toBe('');
  });
});

describe('hostOf', () => {
  it('returns the host without www', () => {
    expect(hostOf('https://www.example.org/x')).toBe('example.org');
    expect(hostOf('not a url')).toBe('not a url');
  });
});
