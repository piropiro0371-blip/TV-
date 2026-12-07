/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readStatus } from '../scripts/status-server.mjs';

describe('「スマホで開く」ページのログ解析', () => {
  it('ngrok: manifest の hostUri から Expo Go のリンクを作る', () => {
    const s = readStatus('Tunnel ready.\nWaiting on http://192.168.1.5:8081\n', 'ab12c-anonymous-8081.exp.direct');
    assert.equal(s.expoGoUrl, 'exp://ab12c-anonymous-8081.exp.direct');
  });

  it('ローカルだけならリンクなし（トンネル待ち）', () => {
    const s = readStatus('Waiting on http://127.0.0.1:8081\n', '127.0.0.1:8081');
    assert.equal(s.ready, true);
    assert.equal(s.expoGoUrl, undefined);
    assert.equal(s.failed, false);
  });

  it('Expo のトンネル（ログの URL）にも対応', () => {
    const s = readStatus('Waiting on \u001b[4mhttp://abcde-anonymous-8081.exp.direct\u001b[24m\n');
    assert.equal(s.expoGoUrl, 'exp://abcde-anonymous-8081.exp.direct');
  });

  it('失敗を検出', () => {
    assert.equal(readStatus('CommandError: ngrok tunnel took too long to connect.\n').failed, true);
  });

  it('172.16.0.0/12 はプライベート扱い', () => {
    assert.equal(readStatus('Waiting on http://172.20.0.3:8081\n', '172.20.0.3:8081').expoGoUrl, undefined);
  });
});
