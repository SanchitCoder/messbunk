export {};
// Usage: (server running) npm run smoke -w server
// Walks the full demo script against the live API and asserts the important invariants.
const BASE = process.env.API ?? 'http://localhost:3001/api';
let failures = 0;

async function call<T = Record<string, any>>(method: string, path: string, body?: unknown): Promise<{ status: number; data: T }> {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data: unknown = text;
  try {
    data = JSON.parse(text);
  } catch {
    /* csv etc. */
  }
  return { status: res.status, data: data as T };
}
const ok = (cond: unknown, label: string, extra?: unknown): void => {
  if (cond) console.log(`  ✔ ${label}`);
  else {
    failures += 1;
    console.log(`  ✘ ${label}`, extra ?? '');
  }
};

const S = 'stu-demo';
const slotId = (date: string, kind = 'dinner'): string => `slot:${date}:bh2:${kind}`;

console.log('1. reset + onboarding');
await call('POST', '/demo/reset');
let r = await call('POST', '/auth/verify', { email: 'x@gmail.com' });
ok(r.status === 422, 'rejects non-kiet email', r.data);
r = await call('POST', '/auth/verify', { email: 'demo@kiet.edu' });
ok(r.status === 200 && r.data.student.id === S, 'verifies demo@kiet.edu');
r = await call('POST', '/auth/hostel', { studentId: S, hostelId: 'bh2' });
ok(r.status === 200, 'sets hostel');

console.log('2. menu pulse');
const cfg = (await call('GET', '/config')).data;
const date: string = cfg.clock.date;
let ex = await call('POST', '/menu/weekly/extract', { imageBase64: 'A'.repeat(200) });
ok(ex.status === 200 && ex.data.menu.monday.dinner.includes('Lauki'), 'weekly extraction (mock) returns Lauki dinner');
let sv = await call('POST', '/menu/weekly', { studentId: S, hostelId: 'bh2', menu: ex.data.menu });
ok(sv.status === 200 && sv.data.reward === 10, 'weekly menu saved + first-upload reward ₹10', sv.data);
ex = await call('POST', '/menu/extract-today', { imageBase64: 'A'.repeat(200) });
let ch = await call('POST', '/menu/change', { studentId: S, hostelId: 'bh2', meal: 'dinner', dishes: ex.data.dishes });
ok(ch.status === 200, 'change submit ok', ch.data);
if (ch.data.status === 'matches_schedule') console.log('    (note: weekly mock already equals today, so no pending change)');
let tm = (await call('GET', `/menu/today?hostelId=bh2&studentId=${S}`)).data;
console.log('    pending:', JSON.stringify(tm.pendingChanges.map((p: any) => `${p.reports}/${p.needed}`)), 'active:', tm.activeDishes.join(','));

console.log('3. rating');
let rt = await call('POST', '/ratings', { studentId: S, hostelId: 'bh2', stars: 2 });
ok(rt.status === 200, 'rating saved', rt.data);
rt = await call('POST', '/ratings', { studentId: S, hostelId: 'bh2', stars: 1 });
tm = (await call('GET', `/menu/today?hostelId=bh2&studentId=${S}`)).data;
ok(tm.myRating === 1 && tm.ratingsCount === 13, 'rating editable, one vote per student', tm);

console.log('4. clock → 5 PM nudge');
let ordersTry = await call('POST', '/orders', { studentId: S, slotId: slotId(date), items: [{ comboId: 'r1-chole-kulche', qty: 1 }] });
ok(ordersTry.status === 409, 'cannot order before slot opens', ordersTry.data);
await call('POST', '/demo/clock', { minute: 17 * 60 });
let nt = (await call('GET', `/notifications?studentId=${S}`)).data;
for (let i = 0; i < 40 && nt.notifications.length === 0; i++) {
  await new Promise((r2) => setTimeout(r2, 500)); // live Groq can take a few seconds
  nt = (await call('GET', `/notifications?studentId=${S}`)).data;
}
ok(nt.notifications.length === 1 && nt.notifications[0].text.length <= 90, 'nudge generated (≤90 chars)', nt);
console.log('    nudge:', nt.notifications[0]?.text);

console.log('5. orders + simulate 20');
const o1 = await call('POST', '/orders', { studentId: S, slotId: slotId(date), items: [{ comboId: 'r1-paneer-bowl', qty: 1 }, { comboId: 'r3-egg-roll', qty: 1 }] });
ok(o1.status === 201 && o1.data.order.feePaid === 30, 'order placed with fee ₹30', o1.data);
const dup = await call('POST', '/orders', { studentId: S, slotId: slotId(date), items: [{ comboId: 'r1-paneer-bowl', qty: 1 }] });
ok(dup.status === 409, 'second order in same slot rejected');
const sim = await call('POST', '/demo/simulate-orders', { hostelId: 'bh2', count: 20 });
ok(sim.data.added === 20 && sim.data.total === 21, '20 bot orders added', sim.data);
let slots = (await call('GET', `/slots?studentId=${S}`)).data.slots;
const dinner = slots.find((s: any) => s.kind === 'dinner');
ok(dinner.orderCount === 21 && dinner.currentFee === 5, 'fee tier ₹5 at 21 orders', dinner);

console.log('6. cutoff 6:30 PM');
await call('POST', '/demo/clock', { minute: 18 * 60 + 29 });
await call('POST', '/demo/clock', { minute: 18 * 60 + 30 });
slots = (await call('GET', `/slots?studentId=${S}`)).data.slots;
const d2 = slots.find((s: any) => s.kind === 'dinner');
ok(d2.status === 'preparing' && d2.finalFee === 5, 'batch confirmed, final fee ₹5', d2);
let myOrders = (await call('GET', `/orders?studentId=${S}`)).data.orders;
const mine = myOrders.find((o: any) => o.slotId === slotId(date));
ok(mine.status === 'confirmed' && mine.refund === 25 && mine.pickupCode === null, 'refund ₹25, code hidden until arrival', mine);

console.log('7. restaurant prep sheet → ready');
let prep = (await call('GET', '/restaurant/r1/prep')).data;
const sheet = prep.sheets.find((s: any) => s.slotId === slotId(date));
ok(sheet.locked && sheet.totalOrders > 0 && sheet.readyByMin === 20 * 60 + 10, 'prep sheet locked with totals', sheet);
let pick = await call('POST', `/rider/batches/${slotId(date)}/picked-up`, {});
ok(pick.status === 409, 'rider cannot pick up before restaurants are ready', pick.data);
for (const rid of ['r1', 'r2', 'r3', 'r4']) {
  const rr = await call('POST', `/restaurant/${rid}/ready`, { slotId: slotId(date) });
  if (rr.status !== 200 && rr.status !== 409) ok(false, `ready ${rid}`, rr.data);
}

console.log('8. rider');
await call('POST', '/demo/clock', { minute: 20 * 60 + 10 });
pick = await call('POST', `/rider/batches/${slotId(date)}/picked-up`, {});
ok(pick.status === 200, 'picked up batch', pick.data);
await call('POST', '/demo/clock', { minute: 20 * 60 + 30 });
let arr = await call('POST', `/rider/batches/${slotId(date)}/arrived`, {});
ok(arr.status === 200, 'arrived at gate');
myOrders = (await call('GET', `/orders?studentId=${S}`)).data.orders;
const mine2 = myOrders.find((o: any) => o.slotId === slotId(date));
ok(/^\d{4}$/.test(mine2.pickupCode ?? ''), 'student sees 4-digit code on arrival', mine2.pickupCode);
let bad = await call('POST', '/rider/verify-code', { slotId: slotId(date), code: mine2.pickupCode === '1234' ? '4321' : '1234', orderId: mine2.id });
ok(bad.status === 422, 'wrong code rejected');
const good = await call('POST', '/rider/verify-code', { slotId: slotId(date), code: mine2.pickupCode, orderId: mine2.id });
ok(good.status === 200, 'correct code → collected', good.data);
await call('POST', '/demo/collect-bots', { slotId: slotId(date) });
const rb = (await call('GET', '/rider/batches')).data.batches[0];
ok(rb.collectedCount === rb.orderCount, 'all collected', { c: rb.collectedCount, n: rb.orderCount });

console.log('9. ops');
await call('POST', '/demo/simulate-campus');
const m = (await call('GET', '/ops/metrics')).data;
ok(m.history.orders > 500 && m.history.tripsSaved > 0, 'history KPIs present', m.history);
ok(m.today.orders >= 21 && m.today.tripsSaved >= 20, 'today KPIs present', m.today);
ok(m.regression.slope < -5 && m.regression.r2 > 0.4, 'score vs orders regression is negative', m.regression);
const pr = (await call('GET', '/ops/predictions')).data;
ok(pr.rows.length === 3 && pr.rows.every((x: any) => x.explanation.length > 5), 'predictions with explanation', pr.rows[0]);
const csv = await call('GET', '/ops/export.csv');
ok(typeof csv.data === 'string' && csv.data.split('\n').length > 150, 'csv export');

console.log('10. failed batch (<10 orders) → decision');
await call('POST', '/demo/clock', { nextDay: true });
const date2: string = (await call('GET', '/demo/clock')).data.clock.date;
await call('POST', '/demo/clock', { minute: 17 * 60 });
const small = await call('POST', '/orders', { studentId: S, slotId: slotId(date2), items: [{ comboId: 'r4-rajma', qty: 1 }] });
ok(small.status === 201, 'order in new day');
await call('POST', '/demo/simulate-orders', { hostelId: 'bh2', count: 4 });
await call('POST', '/demo/clock', { minute: 18 * 60 + 30 });
myOrders = (await call('GET', `/orders?studentId=${S}`)).data.orders;
const aw = myOrders.find((o: any) => o.slotId === slotId(date2));
ok(aw.status === 'awaiting_decision', 'order awaits decision', aw.status);
const sw = await call('POST', `/orders/${aw.id}/decision`, { studentId: S, action: 'normal' });
ok(sw.data.order.status === 'normal_delivery' && sw.data.order.finalFee === 49, 'switch to normal delivery ₹49', sw.data.order);
// second student path: cancel
await call('POST', '/demo/clock', { nextDay: true });

console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
