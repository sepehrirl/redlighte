import test from 'node:test';
import assert from 'node:assert/strict';
import { isPublicIPv4, isPublicIPv6, isSafeEgressUrl } from './downloader-egress.js';

test('egress accepts only ordinary HTTP(S) hostnames and standard ports', () => {
  assert.equal(isSafeEgressUrl('https://example.com/video.mp4'), true);
  assert.equal(isSafeEgressUrl('http://media.example.org/image.jpg'), true);
  for (const value of ['https://example.com:8443/video.mp4','ftp://example.com/file','https://user:pass@example.com/','https://127.0.0.1/','http://169.254.169.254/latest/meta-data/','http://localhost/','http://service.internal/']) assert.equal(isSafeEgressUrl(value), false, value);
  assert.equal(isSafeEgressUrl('https://example.com:443/'), true);
  assert.equal(isSafeEgressUrl('https://example.com/' + 'a'.repeat(2100)), false);
});
test('egress rejects non-public IPv4 ranges', () => {
  for (const ip of ['0.0.0.0','10.0.0.1','100.64.0.1','127.0.0.1','169.254.1.1','172.16.0.1','192.168.1.1','198.18.0.1','203.0.113.1','224.0.0.1','255.255.255.255']) assert.equal(isPublicIPv4(ip), false, ip);
  for (const ip of ['1.1.1.1','8.8.8.8','93.184.216.34']) assert.equal(isPublicIPv4(ip), true, ip);
});
test('egress rejects private and special IPv6 ranges', () => {
  for (const ip of ['::1','::','fc00::1','fe80::1','ff02::1','2001:db8::1','2002::1']) assert.equal(isPublicIPv6(ip), false, ip);
  assert.equal(isPublicIPv6('2606:4700:4700::1111'), true);
});
