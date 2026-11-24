import assert from 'node:assert/strict';
import test from 'node:test';
import {documentsBeforeMoneyReturnUpload, moneyReturnDocumentLinks} from '../../src/lib/finance/money-return.ts';

const proof = 'https://probashlink.com/api/legacy-documents?bucket=passport_docs&name=example.pdf';
const row = doc_url => ({doc_url, money_return_revision: '12'});

test('Money Return appends to the same set of legacy references that its reader displays', () => {
  for (const value of ['', 'PENDING', proof, JSON.stringify(proof), JSON.stringify([proof, proof])]) {
    const parsed = moneyReturnDocumentLinks(value);
    assert.equal(parsed.invalid, false);
    const existing = documentsBeforeMoneyReturnUpload(row(value), '12', 1);
    assert.deepEqual(existing, parsed.urls);
    assert.equal(existing.length, value === 'PENDING' || !value ? 0 : value.startsWith('[') ? 2 : 1);
  }
});

test('Money Return checks the current record and previous references before reserving new files', () => {
  for (const snapshot of [undefined, {...row(proof), money_return_revision: '13'}, {doc_url: proof}]) {
    assert.throws(() => documentsBeforeMoneyReturnUpload(snapshot, '12', 1), /RECORD_CHANGED/);
  }
  const mixed = JSON.stringify([proof, null]);
  assert.deepEqual(moneyReturnDocumentLinks(mixed), {urls: [proof], invalid: true});
  for (const value of [mixed, '{broken', JSON.stringify(Array(100).fill(proof))]) {
    assert.throws(() => documentsBeforeMoneyReturnUpload(row(value), '12', 1), /INVALID_EXISTING_DOCUMENTS/);
  }
});
