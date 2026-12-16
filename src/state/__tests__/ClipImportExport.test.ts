import { describe, expect, it } from 'vitest';
import { ChartData } from '../../core/ChartModel';
import { EditorState } from '../EditorState';

function makeState(): EditorState {
  const chart = ChartData.parse(
    JSON.stringify({
      meta: { version: 'Test', song: { title: 'ClipReg', artist: 'A' } },
      time: [{ beat: [0, 0, 1], bpm: 120 }],
      note: [
        { beat: [1, 0, 1], x: 100, w: 32 },
        { beat: [2, 0, 1], x: 140, w: 32, seg: [{ beat: [1, 0, 1], x: 20 }] },
        { beat: [3, 0, 1], x: 60, w: 48, type: 4 },
      ],
    })
  );
  return new EditorState(chart, 'clipreg.mc');
}

describe('Clip export / import round-trip', () => {
  it('exportClipJSON produces a clip JSON that importClipJSON pastes back with new IDs', () => {
    const state = makeState();
    const before = state.chart.notes.length;
    // Select all 3 notes and copy them (beats become relative to beat 1)
    state.selectedIDs = new Set(state.chart.notes.map((n) => n.id));
    state.copySelection();
    const json = state.exportClipJSON();
    expect(json).not.toBeNull();
    const parsed = JSON.parse(json as string) as { format: string; version: number; count: number; notes: unknown[] };
    expect(parsed.format).toBe('slide-chart-editor-clip');
    expect(parsed.version).toBe(1);
    expect(parsed.count).toBe(3);
    expect(parsed.notes).toHaveLength(3);

    // Paste the exported clip back at the current beat (0): beats 0, 1, 2
    const pasted = state.importClipJSON(json as string);
    expect(pasted).toBe(3);
    expect(state.chart.notes.length).toBe(before + 3);
    expect(state.selectedIDs.size).toBe(3);
    const beats = state.chart.notes.slice(before).map((n) => n.beat.value);
    expect(beats).toEqual([0, 1, 2]);
    // Imported notes carry fresh IDs, not the copied ones
    const oldIds = new Set(state.chart.notes.slice(0, before).map((n) => n.id));
    for (const n of state.chart.notes.slice(before)) {
      expect(oldIds.has(n.id)).toBe(false);
    }
    // Type survives: tap (undefined), slide (undefined), wipe (4)
    expect(state.chart.notes.slice(before).map((n) => n.type ?? 0)).toEqual([0, 0, 4]);
  });

  it('importClipJSON rejects malformed input without touching the chart', () => {
    const state = makeState();
    const before = state.chart.notes.length;
    expect(state.importClipJSON('not json')).toBe(0);
    expect(state.importClipJSON('{"format":"other","version":1,"notes":[]}')).toBe(0);
    expect(state.importClipJSON('{"format":"slide-chart-editor-clip","version":2,"notes":[{"beat":[0,0,1],"x":1,"w":1}]}')).toBe(0);
    expect(state.importClipJSON('{"format":"slide-chart-editor-clip","version":1,"notes":[]}')).toBe(0);
    expect(state.importClipJSON('{"format":"slide-chart-editor-clip","version":1,"notes":[{"beat":"bad","x":1}]}')).toBe(0);
    expect(state.chart.notes.length).toBe(before);
  });
});
