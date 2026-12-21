-- Existing books keep their reading state and get a typographic cover.
alter table public.books
  add column publisher text not null default '' check (char_length(publisher) <= 100),
  add column cover text check (
    (octet_length(cover) <= 90000 and cover ~ '^data:image/jpeg;base64,/9j/[a-zA-Z0-9+/]+=*$')
    or (octet_length(cover) <= 2048 and cover ~ '^https://(covers[.]openlibrary[.]org/b/id/[0-9]+-M[.]jpg$|search[0-9]+[.]kakaocdn[.]net/thumb/|t[0-9]+[.]daumcdn[.]net/)')
  ),
  add column has_cover boolean generated always as (cover is not null) stored;

grant insert (publisher,cover) on public.books to authenticated;
-- Keep parent assignment and all review/credit permissions unchanged.
create policy add_own_photo on public.books for insert to authenticated
  with check (child = (select slot from public.members)
              and cover is not null and cover like 'data:image/jpeg;base64,%');
