import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { POST } from "../app/api/chat/route.ts";
import { LINK_DAY_CAP_MICRO_USD } from "../lib/keys.ts";
import { utcMonth, warsawDay } from "../lib/limits.ts";
import { store } from "../lib/store.ts";
import { chatReply, FACT, modelGives, tokenOf } from "./anthropic.ts";

const THREE_HOURS_S = 10_800;

const ask = (recipient: string) =>
  POST(
    new Request("https://assistant.example.com/api/chat", {
      method: "POST",
      headers: { authorization: `Bearer ${tokenOf(recipient)}` },
      body: JSON.stringify({ message: "Czym się zajmuje ta osoba?" }),
    }),
  );

test("a link that has spent its money of the day waits until midnight in Warsaw, and another is answered", async (t) => {
  // 21:00 in Warsaw.
  mock.timers.enable({ apis: ["Date"], now: new Date("2026-01-15T20:00:00Z") });
  t.after(() => mock.timers.reset());
  const day = warsawDay(new Date());
  const requests = modelGives(chatReply([FACT]), chatReply([FACT]), chatReply([FACT]));

  await store().addSpend({ month: utcMonth(new Date()), recipient: "spender", day }, LINK_DAY_CAP_MICRO_USD - 1);
  assert.equal((await ask("spender")).status, 200);
  assert.ok((await store().spentToday("spender", day)) > LINK_DAY_CAP_MICRO_USD);

  const refused = await ask("spender");
  assert.equal(refused.status, 429);
  assert.equal(refused.headers.get("retry-after"), String(THREE_HOURS_S));
  assert.deepEqual(await refused.json(), {
    code: "quota_exhausted",
    message: "The daily limit of this link is used up.",
    retry_after: THREE_HOURS_S,
  });
  assert.equal(requests.length, 1);
  assert.equal(await store().takeDaySlot("spender", day), 2, "only the answered question took a slot");

  assert.equal((await ask("another")).status, 200);

  mock.timers.tick(THREE_HOURS_S * 1000);
  assert.equal((await ask("spender")).status, 200);
});
