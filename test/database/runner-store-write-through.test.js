/**
 * #18 (CC-1): checkpoint and base station marks write through to the shared
 * runners table (db.runners + useRaceStore.runners), which Home reads.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import CheckpointRepository from '../../src/modules/checkpoint-operations/services/CheckpointRepository';
import { BaseOperationsRepository } from '../../src/modules/base-operations/services/BaseOperationsRepository';
import useBaseOperationsStore from '../../src/modules/base-operations/store/baseOperationsStore';
import { useRaceStore } from '../../src/store/useRaceStore';
import db from '../../src/shared/services/database/schema';

const RACE = 7001;
const T = '2026-12-05T08:10:00.000Z';

const dbStatus = async (n) => (await db.runners.where('[raceId+number]').equals([RACE, n]).first()).status;
const storeStatus = (n) => useRaceStore.getState().runners.find(r => r.number === n)?.status;

beforeEach(async () => {
  await Promise.all(['races', 'runners', 'checkpoints', 'checkpoint_runners', 'base_station_runners', 'withdrawal_records', 'radio_calls']
    .map(t => db[t].clear()));
  await db.races.put({ id: RACE, name: 'Write-through', date: '2026-12-05', minRunner: 1, maxRunner: 3 });
  await db.checkpoints.bulkPut([{ raceId: RACE, number: 1, name: 'CP1' }, { raceId: RACE, number: 2, name: 'CP2' }]);
  const runners = [1, 2, 3].map(number => ({ raceId: RACE, number, status: 'not-started', recordedTime: null }));
  await db.runners.bulkAdd(runners);
  useRaceStore.setState({ currentRaceId: RACE, runners: await db.runners.toArray() });
});

afterEach(() => {
  useRaceStore.setState({ currentRaceId: null, runners: [] });
  useBaseOperationsStore.setState({ currentRaceId: null });
});

describe('checkpoint marks', () => {
  it('markPassed sets passed in the db and the store', async () => {
    await CheckpointRepository.markPassed(RACE, 1, [1, 2], T);
    expect(await dbStatus(1)).toBe('passed');
    expect(await dbStatus(2)).toBe('passed');
    expect(await dbStatus(3)).toBe('not-started');
    expect(storeStatus(1)).toBe('passed');
  });

  it('legacy markRunner and bulkMarkRunners write through too', async () => {
    await CheckpointRepository.markRunner(RACE, 1, 1);
    await CheckpointRepository.bulkMarkRunners(RACE, 1, [2, 3]);
    expect(await Promise.all([1, 2, 3].map(dbStatus))).toEqual(['passed', 'passed', 'passed']);
  });

  it('unmark falls back to not-started, but not while another checkpoint has them', async () => {
    await CheckpointRepository.markPassed(RACE, 1, [1, 2], T);
    await CheckpointRepository.markPassed(RACE, 2, [2], T);
    await CheckpointRepository.unmark(RACE, 1, 1);
    await CheckpointRepository.unmark(RACE, 1, 2);
    expect(await dbStatus(1)).toBe('not-started');
    expect(storeStatus(1)).toBe('not-started');
    expect(await dbStatus(2)).toBe('passed');
  });

  it('setOut DNF / DNS and clearOut', async () => {
    await CheckpointRepository.setOut(RACE, 1, 1, 'dnf');
    await CheckpointRepository.setOut(RACE, 1, 2, 'non-starter');
    expect(await dbStatus(1)).toBe('dnf');
    expect(await dbStatus(2)).toBe('non-starter');
    await CheckpointRepository.clearOut(RACE, 1, 1);
    expect(await dbStatus(1)).toBe('not-started');
  });

  it('restoreSnapshot (Undo of an unmark) writes passed back', async () => {
    await CheckpointRepository.markPassed(RACE, 1, [1], T);
    const snap = await CheckpointRepository.snapshot(RACE, 1, [1]);
    await CheckpointRepository.unmark(RACE, 1, 1);
    expect(await dbStatus(1)).toBe('not-started');
    await CheckpointRepository.restoreSnapshot(RACE, 1, snap);
    expect(await dbStatus(1)).toBe('passed');
  });

  it('leaves another race alone in the in-memory store', async () => {
    useRaceStore.setState({ currentRaceId: 9999 });
    await CheckpointRepository.markPassed(RACE, 1, [1], T);
    expect(await dbStatus(1)).toBe('passed');
    expect(storeStatus(1)).toBe('not-started');
  });
});

describe('base station', () => {
  beforeEach(() => useBaseOperationsStore.setState({ currentRaceId: RACE, currentRace: { id: RACE } }));

  it('a received Finish call marks the runners passed; Undo puts them back', async () => {
    const callId = await useBaseOperationsStore.getState().recordCall(0, [
      { num: 1, t: T, kind: 'ok' }, { num: 2, t: T, kind: 'info' },
    ]);
    expect(await dbStatus(1)).toBe('passed');
    expect(await dbStatus(2)).toBe('passed');
    expect(storeStatus(2)).toBe('passed');

    await useBaseOperationsStore.getState().undoCall(callId);
    expect(await dbStatus(1)).toBe('not-started');
  });

  it('a DNF from base wins over an earlier sighting', async () => {
    await CheckpointRepository.markPassed(RACE, 1, [3], T);
    await new BaseOperationsRepository().withdrawRunner(RACE, 3, null, 'injury', '', T);
    await useBaseOperationsStore.getState().refreshData({ silent: true });
    expect(await dbStatus(3)).toBe('dnf');
  });
});
