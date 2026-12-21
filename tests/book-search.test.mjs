import test from "node:test";
import assert from "node:assert/strict";

test("book-search accepts parents and children but rejects unauthenticated and non-family requests", async (t) => {
  let handler;
  let members = [];
  let searches = 0;
  const secrets = {
    SUPABASE_URL: "https://example.invalid",
    SUPABASE_ANON_KEY: "test",
    KAKAO_REST_API_KEY: "test",
  };
  globalThis.Deno = {
    serve: (fn) => {
      handler = fn;
    },
    env: { get: (key) => secrets[key] },
  };
  t.after(() => {
    delete globalThis.Deno;
  });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.startsWith(secrets.SUPABASE_URL)) {
      assert.equal(options.headers.Authorization, "Bearer test");
      return Response.json(members);
    }
    assert.equal(new URL(url).hostname, "dapi.kakao.com");
    assert.equal(new URL(url).searchParams.get("query"), "어린 왕자 열린책들");
    searches++;
    return Response.json({
      documents: [
        {
          title: "어린 왕자",
          publisher: "열린책들",
          thumbnail: "https://search1.kakaocdn.net/thumb/example",
        },
        { title: "어린 왕자", publisher: "다른 출판사", thumbnail: "" },
      ],
    });
  });
  await import("../supabase/functions/book-search/index.ts");
  const search = (authorized = true) =>
    handler(
      new Request("https://example.invalid/book-search", {
        method: "POST",
        headers: authorized ? { Authorization: "Bearer test" } : {},
        body: JSON.stringify({ title: "어린 왕자", publisher: "열린책들" }),
      }),
    );
  assert.equal((await search(false)).status, 401);
  assert.equal((await search()).status, 403);
  members = [{ slot: 5 }];
  assert.equal((await search()).status, 403);
  assert.equal(searches, 0);
  for (const slot of [0, 1, 2, 3, 4]) {
    members = [{ slot }];
    const response = await search();
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).results, [
      {
        title: "어린 왕자",
        publisher: "열린책들",
        cover: "https://search1.kakaocdn.net/thumb/example",
      },
    ]);
  }
  assert.equal(searches, 5);
});
