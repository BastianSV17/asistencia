import test from 'node:test';
import assert from 'node:assert/strict';
import {distance, fineFor, inWindow, parseLocal} from '../src/rules.js';

test('multas por tramo', () => assert.deepEqual([0, 1, 10, 11, 21, 31].map(m => fineFor(m)), [0, 2, 2, 5, 10, 15]));
test('ventana 08:30 a 11:30', () => {
    const s = parseLocal('2026-12-27 10:30');
    assert.ok(inWindow(s, parseLocal('2026-12-27 08:30')));
    assert.ok(!inWindow(s, parseLocal('2026-12-27 11:31')));
});
test('distancia', () => assert.ok(Math.abs(distance(0, 0, 0, 0.001) - 111) < 1));
import {lateFine} from '../src/rules.js';

test('Bs 10 cada 5 minutos', () => assert.deepEqual([0, 1, 5, 6].map(m => lateFine(m, {
    block: 5,
    rate: 10
})), [0, 10, 10, 20]));
