// Which ended career's retrospective the studio screen should open next (set when a career
// ends: retired, wrapped, or out of work).
let pending: string | undefined;
export const showRetroNext = (careerId: string) => { pending = careerId; };
export const takeRetro = () => { const x = pending; pending = undefined; return x; };
