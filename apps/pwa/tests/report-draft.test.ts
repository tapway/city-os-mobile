import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearAllDrafts, clearDraft, isEmptyDraft, loadDraft, saveDraft, type ReportDraft } from '../src/lib/report-draft';

const draft = (over: Partial<ReportDraft> = {}): ReportDraft => ({
  title: 'Fallen tree',
  description: '',
  incidentTypeCode: '',
  urgency: 'medium',
  reporterName: '',
  reporterContact: '',
  camera: null,
  photos: [],
  ...over,
});

describe('report draft', () => {
  beforeEach(() => clearAllDrafts());

  it('saveDraft_thenLoad_returnsTheSameReportForThatOfficer', async () => {
    await saveDraft('aiman', draft({ description: 'Blocking the road' }));
    expect(await loadDraft('aiman')).toMatchObject({ title: 'Fallen tree', description: 'Blocking the road' });
  });

  it('loadDraft_otherOfficer_getsNothing', async () => {
    await saveDraft('aiman', draft());
    expect(await loadDraft('siti')).toBeNull();
  });

  it('saveDraft_emptyForm_removesTheDraft', async () => {
    await saveDraft('aiman', draft());
    await saveDraft('aiman', draft({ title: '  ' }));
    expect(await loadDraft('aiman')).toBeNull();
  });

  it('saveDraft_keepsPhotos', async () => {
    const photo = new Blob(['jpeg'], { type: 'image/jpeg' });
    await saveDraft('aiman', draft({ title: '', photos: [photo] }));
    expect((await loadDraft('aiman'))?.photos).toHaveLength(1);
  });

  it('clearDraft_removesOnlyThatOfficersDraft', async () => {
    await saveDraft('aiman', draft());
    await saveDraft('siti', draft());
    await clearDraft('aiman');
    expect(await loadDraft('aiman')).toBeNull();
    expect(await loadDraft('siti')).not.toBeNull();
  });

  it('clearAllDrafts_onSignOut_removesEveryDraft', async () => {
    await saveDraft('aiman', draft());
    await saveDraft('siti', draft());
    await clearAllDrafts();
    expect(await loadDraft('aiman')).toBeNull();
    expect(await loadDraft('siti')).toBeNull();
  });

  it('isEmptyDraft_defaultsOnly_isEmpty', () => {
    expect(isEmptyDraft(draft({ title: '' }))).toBe(true);
    expect(isEmptyDraft(draft({ title: '', urgency: 'high' }))).toBe(false);
    expect(isEmptyDraft(draft({ title: '', reporterContact: '012' }))).toBe(false);
  });
});
