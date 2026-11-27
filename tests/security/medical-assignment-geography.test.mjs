import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

async function load(name) {
  const input = readFileSync(new URL('../../src/lib/' + name + '.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(input, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
}

test('official boundary topology uses all 64 verified district keys, with symmetric district and division relations', async () => {
  const { adjacentDistricts, adjacentDivisions } = await load('medical/assignment-geography');
  const { bangladeshDistrictsByDivision } = await load('bangladesh-districts');
  const divisions = Object.keys(bangladeshDistrictsByDivision);
  const districts = Object.values(bangladeshDistrictsByDivision).flat();
  function checkSymmetric(graph, nodes) {
    assert.deepEqual(Object.keys(graph).sort(), nodes.sort());
    for (const node of nodes) {
      assert.ok(graph[node].length);
      assert.equal(new Set(graph[node]).size, graph[node].length);
      for (const neighbor of graph[node]) {
        assert.notEqual(node, neighbor);
        assert.ok(graph[neighbor]?.includes(node));
      }
    }
  }
  checkSymmetric(adjacentDistricts, districts);
  checkSymmetric(adjacentDivisions, divisions);
  assert.equal(Object.values(adjacentDistricts).flat().length, 300);
  assert.equal(Object.values(adjacentDivisions).flat().length, 28);
  assert.ok(adjacentDistricts.Dhaka.includes('Gazipur'));
  assert.ok(adjacentDistricts.Gazipur.includes('Mymensingh'));
  assert.ok(!adjacentDistricts.Dhaka.includes('Panchagarh'));
  assert.ok(!adjacentDivisions.Dhaka.includes('Rangpur'));
});
