import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AETHERGRID_AGENT_DIRECTORY,
  RESEARCH_WORKFLOWS,
  getAgentById,
} from './agentRegistry';

test('AETHERGRID_AGENT_DIRECTORY defines 19 unique specialist agents with explicit boundaries and tools', () => {
  assert.equal(AETHERGRID_AGENT_DIRECTORY.length, 19);
  const ids = new Set(AETHERGRID_AGENT_DIRECTORY.map((a) => a.id));
  assert.equal(ids.size, 19);

  for (const agent of AETHERGRID_AGENT_DIRECTORY) {
    assert.ok(agent.codename.length > 0);
    assert.ok(agent.authorizedTools.length > 0);
    assert.ok(agent.dataBoundary.length > 10);
  }

  for (const requiredId of [
    'HELIOS',
    'TERRA',
    'VECTOR',
    'SYNAPSE',
    'SPECTRA',
    'ARCHIVIST',
    'NAVIGATOR',
    'OBSERVER',
    'SYNTHESIS',
    'VERITAS',
  ] as const) {
    assert.ok(getAgentById(requiredId), `Missing expected agent ${requiredId}`);
  }
  const helios = getAgentById('HELIOS');
  assert.equal(helios?.codename, 'HELIOS-SolarPhysics');
  const veritas = getAgentById('VERITAS');
  assert.equal(veritas?.codename, 'VERITAS-Auditor');
});

test('RESEARCH_WORKFLOWS references valid agent IDs and defines concrete execution steps', () => {
  assert.equal(RESEARCH_WORKFLOWS.length, 5);
  for (const wf of RESEARCH_WORKFLOWS) {
    assert.ok(wf.steps.length >= 3, `Expected at least 3 steps for ${wf.id}`);
    for (const agentId of wf.leadAgents) {
      assert.ok(getAgentById(agentId), `Unknown agent ${agentId} in workflow ${wf.id}`);
    }
  }
});
