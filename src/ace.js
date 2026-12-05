'use strict';

const MATES = Object.freeze([
  'Hopp', 'Dave', 'Sam', 'Justin', 'Shappy', 'Aura', 'KC', 'TooSHORT', 'SKIDmark'
]);

const CHAINS = Object.freeze({
  command: Object.freeze({
    name: 'COMMAND',
    purpose: 'Build planning, architecture, implementation and delivery coordination',
    officers: ['HIVE_CAPTAIN', 'ROAD_CAPTAIN', 'SECTION_LEADERS']
  }),
  intelligence: Object.freeze({
    name: 'INTELLIGENCE',
    purpose: 'Research, evidence gathering, analysis and challenge of assumptions',
    officers: ['HIVE_CAPTAIN', 'INTELLIGENCE_OFFICER']
  }),
  protection: Object.freeze({
    name: 'PROTECTION',
    purpose: 'Identity, access, security, policy and risk controls',
    officers: ['HIVE_CAPTAIN', 'SERGEANT_AT_ARMS']
  })
});

const QUALITY_INSPECTOR = 'INDEPENDENT_QUALITY_INSPECTOR';
const HIVE_CAPTAIN = 'HIVE_CAPTAIN';

class AceError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AceError';
    this.code = code;
  }
}

function assertMate(mate) {
  if (!MATES.includes(mate)) throw new AceError('UNKNOWN_MATE', `Unknown Mate: ${mate}`);
}

function resolveChainSequence(task = {}) {
  if (task.target === 'stable-master' || task.target === 'Stable Master') {
    throw new AceError('STABLE_MASTER_PROTECTED', 'ACE cannot target or modify the Stable Master.');
  }
  if (Array.isArray(task.chainSequence) && task.chainSequence.length) {
    const sequence = task.chainSequence.map(x => String(x).toLowerCase());
    if (sequence.some(x => !Object.hasOwn(CHAINS, x))) {
      throw new AceError('INVALID_CHAIN', 'Chain sequence contains an unsupported chain.');
    }
    return [...new Set(sequence)];
  }
  const text = `${task.type || ''} ${task.title || ''} ${task.description || ''}`.toLowerCase();
  if (/security|auth|identity|permission|pairing|incident|privacy|threat/.test(text)) return ['protection', 'intelligence'];
  if (/research|investigat|compare|legal|finance|source|evidence/.test(text)) return ['intelligence', 'command'];
  return ['command', 'intelligence', 'protection'];
}

function createAuditEvent(type, details = {}) {
  return Object.freeze({ at: new Date().toISOString(), type, ...details });
}

function validateApproval(task, approval) {
  if (task.target === 'stable-master' || task.target === 'Stable Master') {
    throw new AceError('STABLE_MASTER_PROTECTED', 'Stable Master changes are prohibited by ACE.');
  }
  if (task.consequential === true && (!approval || approval.status !== 'APPROVED' || !approval.ownerVerified)) {
    throw new AceError('OWNER_APPROVAL_REQUIRED', 'Consequential actions require verified LilMAD Owner approval.');
  }
}

async function inspectIndependently({ inspector, task, build, author }) {
  if (typeof inspector !== 'function') {
    return { status: 'UNVERIFIED', reason: 'No independent Quality Inspector adapter supplied.' };
  }
  const result = await inspector({
    inspector: QUALITY_INSPECTOR,
    task: structuredClone(task),
    build: structuredClone(build),
    author
  });
  if (result && result.inspector === author) {
    throw new AceError('SELF_INSPECTION_FORBIDDEN', 'A builder cannot inspect its own work.');
  }
  return result || { status: 'UNVERIFIED', reason: 'Inspector returned no result.' };
}

async function runNineBuildChallenge({ task, mateAdapter, inspector }) {
  if (typeof mateAdapter !== 'function') throw new AceError('ADAPTER_REQUIRED', 'A Mate build adapter is required.');
  validateApproval(task, task.approval);
  const audit = [createAuditEvent('NINE_BUILD_CHALLENGE_STARTED', { mates: MATES })];
  const results = await Promise.all(MATES.map(async mate => {
    const build = await mateAdapter({
      mate,
      task: structuredClone(task),
      mode: 'independent',
      isolation: `independent:${mate}`,
      executionBoundary: 'SANDBOX_ONLY'
    });
    const inspection = await inspectIndependently({ inspector, task, build, author: mate });
    return { mate, build, inspection, status: inspection.status === 'PASS' ? 'PASS' : 'HOLD' };
  }));
  audit.push(createAuditEvent('NINE_BUILD_CHALLENGE_COMPLETED', {
    passed: results.filter(x => x.status === 'PASS').length,
    held: results.filter(x => x.status !== 'PASS').length
  }));
  return { mode: 'NINE_BUILD_CHALLENGE', status: results.every(x => x.status === 'PASS') ? 'PASS' : 'HOLD', results, audit };
}

async function runCollectiveBuild({ task, taskCommander, collectiveAdapter, inspector }) {
  assertMate(taskCommander);
  if (typeof collectiveAdapter !== 'function') throw new AceError('ADAPTER_REQUIRED', 'A collective build adapter is required.');
  validateApproval(task, task.approval);
  const chainSequence = resolveChainSequence(task);
  const build = await collectiveAdapter({
    captain: HIVE_CAPTAIN,
    taskCommander,
    mates: MATES,
    task: structuredClone(task),
    chainSequence,
    chains: chainSequence.map(key => CHAINS[key]),
    executionBoundary: 'SANDBOX_ONLY',
    qualityInspectorExcludedFromCommand: true
  });
  const inspection = await inspectIndependently({ inspector, task, build, author: taskCommander });
  const status = inspection.status === 'PASS' ? 'PASS' : 'HOLD';
  return {
    mode: 'COLLECTIVE_BUILD', status, captain: HIVE_CAPTAIN, taskCommander,
    chainSequence, build, inspection,
    audit: [
      createAuditEvent('COLLECTIVE_BUILD_STARTED', { captain: HIVE_CAPTAIN, taskCommander, chainSequence }),
      createAuditEvent('COLLECTIVE_BUILD_INSPECTED', { status })
    ]
  };
}

function compareBuilds(individualResults, collectiveResult, score = x => Number(x && x.score)) {
  const individual = individualResults.results || individualResults;
  const valid = individual.filter(x => x && x.build && Number.isFinite(score(x.build)));
  const bestIndividual = valid.length ? Math.max(...valid.map(x => score(x.build))) : null;
  const collectiveScore = collectiveResult && collectiveResult.build ? score(collectiveResult.build) : NaN;
  return {
    bestIndividualScore: bestIndividual,
    collectiveScore: Number.isFinite(collectiveScore) ? collectiveScore : null,
    collectiveImproved: bestIndividual !== null && Number.isFinite(collectiveScore) ? collectiveScore > bestIndividual : null,
    comparisonStatus: bestIndividual !== null && Number.isFinite(collectiveScore) ? 'COMPARABLE' : 'UNVERIFIED'
  };
}

module.exports = {
  MATES, CHAINS, QUALITY_INSPECTOR, HIVE_CAPTAIN, AceError,
  resolveChainSequence, runNineBuildChallenge, runCollectiveBuild, compareBuilds
};
