import { posterLook } from '../src/ui/posterLook';

describe('poster looks', () => {
  it('never repeat tone, framing or overlay between two installments in a row', () => {
    for (const key of ['classic:lieHard', 'fr:film-abc|123', 'x']) {
      for (let k = 1; k < 30; k++) {
        const a = posterLook(key, k - 1), b = posterLook(key, k);
        expect(a.tone).not.toBe(b.tone);
        expect(a.framing).not.toBe(b.framing);
        expect(a.overlay).not.toBe(b.overlay);
      }
    }
  });
  it('take 200+ installments to repeat a whole look', () => {
    const seen = new Set<string>();
    for (let k = 0; k < 200; k++) { const l = posterLook('classic:lieHard', k); seen.add(`${l.tone}|${l.framing}|${l.overlay}`); }
    expect(seen.size).toBe(200);
  });
  it("show a classic's first film as painted", () => {
    expect(posterLook('classic:lieHard', 0, true)).toMatchObject({ tone: 'color', framing: 'full', overlay: 'none', flip: false });
  });
});
