'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MATES, HIVE_CAPTAIN, QUALITY_INSPECTOR, AceError,
  resolveChainSequence, runNineBuildChallenge, runCollectiveBuild, compareBuilds
} = require('../src/ace');

const inspector = async ({ inspector: name, build }) => ({ inspector: name, status: build.testsPass ? 'PASS' : 'FAIL' });

test('all nine Mates are eligible for an independent full build', async () => {
  const calls = [];
  const result = await runNineBuildChallenge({
    task: { title: 'Build a sandbox feature' },
    mateAdapter: async ({ mate, isolation, executionBoundary }) => {
      calls.push({ mate, isolation, executionBoundary });
      return { mate, testsPass: true, score: 80 };
    },
    inspector
  });
  assert.equal(calls.length, 9);
  assert.deepEqual(calls.map(x => x.mate), MATES);
  assert.equal(new Set(calls.map(x => x.isolation)).size, 9);
  assert.ok(calls.every(x => x.executionBoundary === 'SANDBOX_ONLY'));
  assert.equal(result.status, 'PASS');
});

test('security tasks select Protection then Intelligence', () => {
  assert.deepEqual(resolveChainSequence({ type: 'security authentication review' }), ['protection', 'intelligence']);
});

test('research tasks select Intelligence then Command', () => {
  assert.deepEqual(resolveChainSequence({ title: 'Research source comparison' }), ['intelligence', 'command']);
});

test('ordinary build can interchange all three chains', () => {
  assert.deepEqual(resolveChainSequence({ title: 'Build application feature' }), ['command', 'intelligence', 'protection']);
});

test('collective build has permanent HIVE Captain and interchangeable Mate task commander', async () => {
  let received;
  const result = await runCollectiveBuild({
    task: { title: 'Build feature', chainSequence: ['intelligence', 'command', 'protection'] },
    taskCommander: 'Dave',
    collectiveAdapter: async args => { received = args; return { testsPass: true, score: 95 }; },
    inspector
  });
  assert.equal(received.captain, HIVE_CAPTAIN);
  assert.equal(received.taskCommander, 'Dave');
  assert.deepEqual(received.chainSequence, ['intelligence', 'command', 'protection']);
  assert.equal(received.qualityInspectorExcludedFromCommand, true);
  assert.equal(result.status, 'PASS');
});

test('Quality Inspector is independent and not a Mate/officer', async () => {
  let name;
  await runCollectiveBuild({
    task: { title: 'Build feature' }, taskCommander: 'Hopp',
    collectiveAdapter: async () => ({ testsPass: true }),
    inspector: async args => { name = args.inspector; return { inspector: args.inspector, status: 'PASS' }; }
  });
  assert.equal(name, QUALITY_INSPECTOR);
  assert.equal(MATES.includes(QUALITY_INSPECTOR), false);
});

test('builder cannot inspect its own work', async () => {
  await assert.rejects(() => runCollectiveBuild({
    task: { title: 'Build feature' }, taskCommander: 'Hopp',
    collectiveAdapter: async () => ({ testsPass: true }),
    inspector: async () => ({ inspector: 'Hopp', status: 'PASS' })
  }), error => error instanceof AceError && error.code === 'SELF_INSPECTION_FORBIDDEN');
});

test('consequential actions require verified Owner approval', async () => {
  await assert.rejects(() => runCollectiveBuild({
    task: { title: 'Deploy', consequential: true }, taskCommander: 'Sam',
    collectiveAdapter: async () => ({ testsPass: true }), inspector
  }), error => error.code === 'OWNER_APPROVAL_REQUIRED');
});

test('Stable Master is always protected', async () => {
  await assert.rejects(() => runCollectiveBuild({
    task: { title: 'Change master', target: 'stable-master' }, taskCommander: 'Sam',
    collectiveAdapter: async () => ({ testsPass: true }), inspector
  }), error => error.code === 'STABLE_MASTER_PROTECTED');
});

test('missing independent inspection holds result', async () => {
  const result = await runCollectiveBuild({
    task: { title: 'Build feature' }, taskCommander: 'KC',
    collectiveAdapter: async () => ({ testsPass: true, score: 90 })
  });
  assert.equal(result.status, 'HOLD');
  assert.equal(result.inspection.status, 'UNVERIFIED');
});

test('collective score is compared to best individual without assuming it wins', () => {
  const individual = { results: [{ build: { score: 92 } }, { build: { score: 85 } }] };
  const collective = { build: { score: 90 } };
  const comparison = compareBuilds(individual, collective);
  assert.equal(comparison.bestIndividualScore, 92);
  assert.equal(comparison.collectiveScore, 90);
  assert.equal(comparison.collectiveImproved, false);
  assert.equal(comparison.comparisonStatus, 'COMPARABLE');
});

test('invalid task commander is rejected', async () => {
  await assert.rejects(() => runCollectiveBuild({
    task: { title: 'Build feature' }, taskCommander: 'HIVE_CAPTAIN',
    collectiveAdapter: async () => ({}), inspector
  }), error => error.code === 'UNKNOWN_MATE');
});
