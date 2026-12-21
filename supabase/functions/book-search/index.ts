const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const reply = (body: unknown, status = 200) =>
  Response.json(body, { headers, status });

type Result = { title: string; publisher: string; cover: string | null };
const normalize = (s: string) => s.replace(/\s+/g, "").toLowerCase();

async function kakao(
  title: string,
  publisher: string,
  key: string,
): Promise<Result[]> {
  const params = new URLSearchParams({
    query: publisher ? title + " " + publisher : title,
    size: "30",
  });
  if (!publisher) params.set("target", "title");
  const response = await fetch(
    "https://dapi.kakao.com/v3/search/book?" + params,
    {
      headers: { Authorization: "KakaoAK " + key },
      signal: AbortSignal.timeout(7000),
    },
  );
  if (!response.ok) throw Error();
  const { documents } = await response.json();
  return documents.map(
    (b: { title: string; publisher: string; thumbnail: string }) => ({
      title: b.title,
      publisher: b.publisher || "",
      cover:
        /^https:\/\/(search\d+\.kakaocdn\.net\/thumb\/|t\d+\.daumcdn\.net\/)/.test(
          b.thumbnail,
        )
          ? b.thumbnail
          : null,
    }),
  );
}

async function openLibrary(
  title: string,
  publisher: string,
): Promise<Result[]> {
  const quoted = (s: string) => '"' + s.replace(/["\\]/g, " ") + '"';
  const compact = title.replace(/\s+/g, "");
  const terms =
    /[가-힣]/.test(title) && compact !== title ? [title, compact] : [title];
  let q = "title:(" + terms.map(quoted).join(" OR ") + ")";
  if (publisher) q += " AND publisher:" + quoted(publisher);
  const params = new URLSearchParams({
    q,
    fields: "title,publisher,cover_i",
    limit: "12",
    lang: "ko",
  });
  const response = await fetch(
    "https://openlibrary.org/search.json?" + params,
    {
      headers: { "User-Agent": "JTCFamily/1.0" },
      signal: AbortSignal.timeout(7000),
    },
  );
  if (!response.ok) throw Error();
  const { docs } = await response.json();
  return docs.map(
    (b: { title: string; publisher?: string[]; cover_i?: number }) => ({
      title: b.title,
      // A work can aggregate multiple editions with different publishers.
      publisher: publisher
        ? (b.publisher?.find((p) =>
            normalize(p).includes(normalize(publisher)),
          ) ?? publisher)
        : b.publisher?.length === 1
          ? b.publisher[0]
          : "",
      cover:
        b.cover_i && b.cover_i > 0
          ? "https://covers.openlibrary.org/b/id/" + b.cover_i + "-M.jpg"
          : null,
    }),
  );
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return reply({}, 405);
  const authorization = req.headers.get("authorization");
  if (!authorization) return reply({}, 401);
  try {
    // The caller's token and members RLS determine which slot is visible.
    const profile = await fetch(
      Deno.env.get("SUPABASE_URL") + "/rest/v1/members?select=slot",
      {
        headers: {
          apikey: Deno.env.get("SUPABASE_ANON_KEY")!,
          Authorization: authorization,
        },
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!profile.ok) return reply({}, 401);
    const members = await profile.json();
    if (members.length !== 1 || ![0, 1, 2, 3, 4].includes(members[0].slot))
      return reply({}, 403);
    const body = await req.json().catch(() => null);
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const publisher =
      typeof body?.publisher === "string" ? body.publisher.trim() : "";
    if (!title || title.length > 120 || publisher.length > 100)
      return reply({}, 400);
    const key = Deno.env.get("KAKAO_REST_API_KEY")?.trim();
    const books = key
      ? await kakao(title, publisher, key)
      : await openLibrary(title, publisher);
    const results = books
      .filter(
        (b) =>
          b.title &&
          b.title.length <= 120 &&
          b.publisher.length <= 100 &&
          normalize(b.publisher).includes(normalize(publisher)),
      )
      .slice(0, 12);
    return reply({ source: key ? "Daum 책" : "Open Library", results });
  } catch {
    return reply({}, 503);
  }
});
