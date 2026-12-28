import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPendingVerify } from '../src/lib/pending-verify';
import { verifyTicket } from '../src/lib/help-api';

describe('pending verify', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const setup = (send = vi.fn().mockResolvedValue(undefined)) => {
    const onDone = vi.fn();
    const onError = vi.fn();
    return { send, onDone, onError, pending: createPendingVerify({ send, onDone, onError }) };
  };

  it('swipe_sendsAfter5s', async () => {
    const { send, onDone, pending } = setup();
    pending.add('T-1', 'confirm');
    await vi.advanceTimersByTimeAsync(4999);
    expect(send).not.toHaveBeenCalled();
    expect(pending.pending()).toEqual(['T-1']);
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledWith('T-1', 'confirm');
    expect(onDone).toHaveBeenCalledWith('T-1', 'confirm');
    expect(pending.pending()).toEqual([]);
  });

  it('undoWithin5s_neverSends', async () => {
    const { send, pending } = setup();
    pending.add('T-1', 'void');
    await vi.advanceTimersByTimeAsync(3000);
    pending.undo('T-1');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(send).not.toHaveBeenCalled();
    expect(pending.pending()).toEqual([]);
  });

  it('flush_sendsAllPendingNow', async () => {
    const { send, pending } = setup();
    pending.add('T-1', 'confirm');
    pending.add('T-2', 'void');
    pending.flush();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenCalledWith('T-2', 'void');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('sendFailure_reportsUidAndError_andRowReturns', async () => {
    const err = new Error('offline');
    const { onDone, onError, pending } = setup(vi.fn().mockRejectedValue(err));
    pending.add('T-1', 'confirm');
    await vi.advanceTimersByTimeAsync(5000);
    expect(onError).toHaveBeenCalledWith('T-1', 'confirm', err);
    expect(onDone).not.toHaveBeenCalled();
    expect(pending.pending()).toEqual([]);
  });

  it('secondSwipeOnSameTicket_ignored', async () => {
    const { send, pending } = setup();
    pending.add('T-1', 'confirm');
    pending.add('T-1', 'void');
    await vi.advanceTimersByTimeAsync(5000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith('T-1', 'confirm');
  });
});

describe('pending verify, after review', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('undo_afterSendStarted_returnsFalse', async () => {
    const send = vi.fn(() => new Promise(() => {})); // never resolves: a slow network
    const pending = createPendingVerify({ send, onDone: vi.fn(), onError: vi.fn() });
    pending.add('T-1', 'confirm');
    expect(pending.undo('T-1')).toBe(true);
    pending.add('T-1', 'confirm');
    await vi.advanceTimersByTimeAsync(5000);
    expect(pending.undo('T-1')).toBe(false);
  });

  it('undoAll_returnsEveryHeldUid_andNothingIsSent', async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const pending = createPendingVerify({ send, onDone: vi.fn(), onError: vi.fn() });
    pending.add('T-1', 'confirm');
    pending.add('T-2', 'void');
    expect(pending.undoAll().sort()).toEqual(['T-1', 'T-2']);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(send).not.toHaveBeenCalled();
  });

  it('onChange_reportsHeldCount_asItemsAreAddedSentAndUndone', async () => {
    const onChange = vi.fn();
    const pending = createPendingVerify({ send: vi.fn().mockResolvedValue(undefined), onDone: vi.fn(), onError: vi.fn(), onChange });
    pending.add('T-1', 'confirm');
    pending.add('T-2', 'void');
    pending.undo('T-2');
    await vi.advanceTimersByTimeAsync(5000);
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([1, 2, 1, 0]);
  });
});

describe('verifyTicket', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('verifyTicket_confirm_postsConfirmAction', async () => {
    await verifyTicket('CH-1', 'confirm');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/v1/events/CH-1/actions/confirm');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({});
  });

  it('verifyTicket_void_sendsFalsePositiveReason', async () => {
    await verifyTicket('CH-1', 'void');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/v1/events/CH-1/actions/void');
    expect(JSON.parse(init.body)).toEqual({ fields: { reason: 'False positive' } });
  });

  it('verifyTicket_voidWithReason_sendsTypedReason', async () => {
    await verifyTicket('CH-1', 'void', 'Duplicate of CH-0');
    const [, init] = fetchMock.mock.calls[0]!;
    expect(JSON.parse(init.body)).toEqual({ fields: { reason: 'Duplicate of CH-0' } });
  });
});
