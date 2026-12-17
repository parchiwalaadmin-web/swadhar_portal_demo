import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildStudentsTemplateBuffer,
  buildTransactionsTemplateBuffer,
  inrToPaise,
  normalizeMobile,
  readSpreadsheetRows,
} from '../services/excelImport.js';

test('normalizeMobile strips non-digits and keeps last 10 digits', () => {
  assert.equal(normalizeMobile('+91 98765-43210'), '9876543210');
  assert.equal(normalizeMobile('09876543210'), '9876543210');
  assert.equal(normalizeMobile('12345'), '12345');
});

test('inrToPaise converts decimal INR strings safely to integer paise', () => {
  assert.equal(inrToPaise('25500'), 2550000);
  assert.equal(inrToPaise('1,250.50'), 125050);
  assert.equal(inrToPaise('-10'), -1);
  assert.equal(inrToPaise('abc'), -1);
});

test('Excel templates round-trip cleanly through readSpreadsheetRows', async () => {
  const studentBuf = await buildStudentsTemplateBuffer();
  const studentRows = await readSpreadsheetRows(studentBuf, 'students.xlsx');
  assert.equal(studentRows.length, 1);
  assert.equal(studentRows[0].student_code, 'SW2025001');
  assert.equal(studentRows[0].mobile, '9876543210');

  const txnBuf = await buildTransactionsTemplateBuffer();
  const txnRows = await readSpreadsheetRows(txnBuf, 'transactions.xlsx');
  assert.equal(txnRows.length, 1);
  assert.equal(txnRows[0].utr_no, 'UTR202511180001');
  assert.equal(txnRows[0].disbursed_inr, '25500');
});
