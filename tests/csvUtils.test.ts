import assert from 'node:assert/strict';
import { test } from 'node:test';
import { escapeCsvCell } from '../src/shared/csvUtils.ts';

test('escapeCsvCell quotes plain values and escapes internal quotes', () => {
  assert.equal(escapeCsvCell('Finished slides'), '"Finished slides"');
  assert.equal(escapeCsvCell('Called "Sam" today'), '"Called ""Sam"" today"');
  assert.equal(escapeCsvCell(null), '""');
  assert.equal(escapeCsvCell(undefined), '""');
  assert.equal(escapeCsvCell(85), '"85"');
  assert.equal(escapeCsvCell(-5), '"-5"');
});

test('escapeCsvCell neutralizes spreadsheet formula injection prefixes', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A5)'), `"'=SUM(A1:A5)"`);
  assert.equal(escapeCsvCell('+1234'), `"'+1234"`);
  assert.equal(escapeCsvCell('-cmd'), `"'-cmd"`);
  assert.equal(escapeCsvCell('@mention'), `"'@mention"`);
  assert.equal(escapeCsvCell('\tindented'), `"'\tindented"`);
  assert.equal(escapeCsvCell('\rline'), `"'\rline"`);
});
