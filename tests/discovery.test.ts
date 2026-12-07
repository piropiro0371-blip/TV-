/// <reference types="node" />
import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { type FakeBravia, startFakeBravia } from '../dev/fake-bravia.mjs';
import { scanHosts, subnetHosts } from '@/discovery/scan';

let tv: FakeBravia;
let other: http.Server;
let otherHost: string;

before(async () => {
  tv = await startFakeBravia({ model: 'KJ-65X90L' });
  // テレビではない Web サーバー
  other = http.createServer((_, res) => {
    res.writeHead(404);
    res.end('not found');
  });
  await new Promise<void>((r) => other.listen(0, '127.0.0.1', r));
  otherHost = `127.0.0.1:${(other.address() as { port: number }).port}`;
});
after(async () => {
  await tv.close();
  other.close();
});

describe('subnetHosts', () => {
  it('同じ /24 の 253 台（自分以外）', () => {
    const hosts = subnetHosts('192.168.1.23');
    assert.equal(hosts.length, 253);
    assert.equal(hosts[0], '192.168.1.1');
    assert.equal(hosts.at(-1), '192.168.1.254');
    assert.ok(!hosts.includes('192.168.1.23'));
  });

  it('IP でなければ空', () => {
    assert.deepEqual(subnetHosts('garbage'), []);
  });
});

describe('scanHosts', () => {
  it('BRAVIA だけを機種名つきで見つける', async () => {
    const progress: number[] = [];
    const found = await scanHosts(['127.0.0.1:9', otherHost, tv.host], { onProgress: (d) => progress.push(d) });
    assert.deepEqual(found, [{ host: tv.host, driver: 'bravia', maker: 'ソニー', model: 'KJ-65X90L' }]);
    assert.equal(progress.length, 3);
  });

  it('中断できる', async () => {
    let n = 0;
    const found = await scanHosts(Array(50).fill('127.0.0.1:9'), { concurrency: 1, isCancelled: () => ++n > 5 });
    assert.equal(found.length, 0);
    assert.ok(n < 10);
  });
});
