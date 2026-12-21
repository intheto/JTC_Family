-- Preserve existing photos. New books use a catalog URL (validated by the
-- existing cover constraint) or NULL for a cover rendered from the title.
drop policy add_own_photo on public.books;
alter policy assign_book on public.books
  with check (
    (select slot from public.members) in (0, 1, child)
    and (cover is null or cover like 'https://%')
  );
